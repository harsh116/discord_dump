const fs = require("fs");
const path = require("path");

const {
  promiseSetTimeout,

  jsonToSQL,
  getLastRecordFromTable,
  errLogger,
} = require("../utils/utils");

const {
  SERVER_BASE_DIRRECTORY,

  SERVER_BASE_DIRRECTORY_BIN,
  exportstatus,
  exportStatusEnums,
} = require("../constants");

const configs = require("../../config.json");
const {
  generateAttachmentObjs,
  generateEmbedsObj,
  downloadAttachments,
  downloadEmbeds,
  resumeDownloads,
} = require("./helpers");

// this function will concat 2 maps and add additional information related to embeds ,attachments and author details
// messageMap elements have to be added to messagesMap
const pushToMessagesMap = (
  messageMap,
  messagesMap,
  attachmentObjs,
  embedsObjs = []
) => {
  [...messageMap.keys()].forEach((msgKey) => {
    const msgValue = messageMap.get(msgKey);

    generateAttachmentObjs(msgValue, attachmentObjs);
    generateEmbedsObj(msgValue, embedsObjs);

    msgValue["authorDetails"] = {
      username: msgValue.author.username,
      displayname: msgValue.author.globalName,
      authorId: msgValue.author.id,  
    };

    messagesMap.set(msgKey, msgValue);
  });
};

// function to fetch and export messages of channel by channelID
// channel parameter is channelID here and client is instance of discord bot passed
const getMessagesOfChannel = async (channel, client) => {
  try {
    const channelMessagesPathDirectory = `${SERVER_BASE_DIRRECTORY}/messages`;

    const channelMessagesPath = `${channelMessagesPathDirectory}/${channel}.json`;
    const channelMessagesBinPathDirectory = `${SERVER_BASE_DIRRECTORY_BIN}/messages`;
    const channelMessagesBinPath = path.join(
      channelMessagesBinPathDirectory,
      `${channel}.db`
    );

    // if resume download mode is true then check if relevant file exist and if it does then dont resume downloading of media
    if (
      (configs.toggles.resumeDownloads &&
        exportstatus === exportStatusEnums.TEXT &&
        fs.existsSync(channelMessagesPath)) ||
      (exportstatus === exportStatusEnums.BINARY &&
        fs.existsSync(channelMessagesBinPath))
    ) {
      await resumeDownloads(channelMessagesPath);
      return;
    }

    // if update mode is false then check if relevant file exist and if it does then dont continue
    if (
      (!configs.toggles.updateMode &&
        exportstatus === exportStatusEnums.TEXT &&
        fs.existsSync(channelMessagesPath)) ||
      (exportstatus === exportStatusEnums.BINARY &&
        fs.existsSync(channelMessagesBinPath))
    ) {
      console.log(` channel with channelid ${channel} exists`);
      return;
    }

    // these arrays will store info which is to be used later to dowload files
    // array of {attachmentURL, channelID, attachmentID}
    const attachmentsObjs = [];
    const embedsObjs = [];

    const channelValue = await client.channels.cache.get(channel);
    const channelDetails = {
      id: channel,
      name: channelValue.name,
    };

    // to discard following staement if its not text channel or thread of text channel or forum based channel
    if (channelValue.type != 0 && channelValue.type != 11) {
      return;
    }

    // logging channel id and channel name of which messages will be fetched
    console.log("channel details: ", channelDetails);

    const channelObj = channelValue;

    // array which stores message infos
    let messagesCollection = [];

    // as json is in reverse order so last message id is at first so named firstKey to store lastmessageID
    let firstKey = null;

    // creating messages folder if not created in both text and bin directories
    fs.mkdirSync(channelMessagesPathDirectory, { recursive: true });
    fs.mkdirSync(channelMessagesBinPathDirectory, { recursive: true });

    if (
      exportstatus === exportStatusEnums.TEXT &&
      fs.existsSync(channelMessagesPath) &&
      configs.toggles.refetchMode == false
    ) {
      // parsing messages list from json if it exsists and then getting lastmessageID
      messagesCollection = messagesCollection.concat(
        JSON.parse(fs.readFileSync(channelMessagesPath))
      );
      firstKey = messagesCollection?.[0]?.id;
    } else if (
      exportstatus === exportStatusEnums.BINARY &&
      fs.existsSync(channelMessagesBinPath) &&
      configs.toggles.refetchMode == false
    ) {
      // getting last record of table and retrieving id of it
      const lastRecord = getLastRecordFromTable(
        channelMessagesBinPath,
        "messages"
      );

      firstKey = lastRecord?.id;
    }

    // as we will get messages as map so creating a collector variable of empty map initially
    const messages = new Map();

    let message = null;

    // getting last message info
    try {
      message = await channelObj.messages.fetch({
        limit: 1,
        // only include this after property if messageID ie first property of messageCollection object exists
        ...(firstKey && { after: `${firstKey}` }),
      });
    } catch (err) {
      console.log("error in fetching messages: ", err);
      errLogger.log("error in fetching messages: ", err);
      return;
    }

    pushToMessagesMap(message, messages, attachmentsObjs, embedsObjs);

    // as we can get maximum of last 100 messages so using loop to get them all 100 by 100
    let i = 0;
    while (message) {
      // so if there are already messages of this channel stored then firstkey exist and before property will not be used and  after property will be used instead
      // in after if its first time then message id will not be taken as value and instead it will be firstkey (id of last message)
      const messagePage = await channelObj.messages.fetch({
        limit: 100,
        ...(!firstKey && { before: message.id }),

        ...(firstKey && { after: `${message?.id ? message.id : firstKey}` }),
      });

      pushToMessagesMap(messagePage, messages, attachmentsObjs, embedsObjs);

      if (firstKey) {
        message = messagePage.size > 0 ? messagePage.at(0) : null;
      } else {
        message =
          messagePage.size > 0 ? messagePage.at(messagePage.size - 1) : null;
      }

      i++;
      // every 300 messages
      if (i % 3 === 0) {
        storingMessage();
      }

      await promiseSetTimeout(500);
    }

    console.log("messages fetched: ", messages.size);

    function storingMessage() {
      // as we need in descending order so reversing it
      const messagesMapToArray = [...messages.values()];

      // for message values extracted using after  they are in ascending order so making them in descending order
      if (firstKey) {
        messagesMapToArray.reverse();
      }

      if (exportstatus === exportStatusEnums.TEXT) {
        fs.writeFileSync(
          channelMessagesPath,
          JSON.stringify([...messagesMapToArray, ...messagesCollection])
        );
      } else if (exportstatus === exportStatusEnums.BINARY) {
        // when storing as binary then storing them in ascending order
        messagesMapToArray.reverse();

        // converting messages json to sqlitedb and passing append mode so only latest fetched will be added
        const jsonMessageMaptoArray = JSON.stringify(messagesMapToArray);
        jsonToSQL(
          jsonMessageMaptoArray,
          channelMessagesBinPathDirectory,
          `${channel}.db`,
          "messages",
          "id",
          true
        );
      }
    }

    storingMessage();

    await downloadAttachments(attachmentsObjs);
    await downloadEmbeds(embedsObjs);

    await promiseSetTimeout(1000);
  } catch (err) {
    console.log(`err in getting messages of channel ${channel}: `, err);
    errLogger.log(`err in getting messages of channel ${channel}: `, err);
  }
};

module.exports = { getMessagesOfChannel };
