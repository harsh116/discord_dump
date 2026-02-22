const fs = require("fs");
const path = require("path");

const {
  promiseSetTimeout,
  httpsDownloadPromise,
  jsonToSQL,
  getLastRecordFromTable,
} = require("./utils");

const {
  SERVER_BASE_DIRRECTORY,
  ATTACHMENT_ROOT_FOLDER,
  ENABLE_ATTACHMENT_DOWNLOAD,
  ATTACHMENT_ROOT_FOLDER_LOCATION,
  EMBEDS_ROOT_FOLDER_LOCATION,
  EMBEDS_ROOT_FOLDER,
  ENABLE_EMBED_DOWNLOAD,
  FILES_ROOT_FOLDER_LOCATION,
  FILES_ROOT_FOLDER,
  SERVER_BASE_DIRRECTORY_BIN,
  exportstatus,
  exportStatusEnums,
} = require("./constants");

const configs = require("./config.json");

const parseNameFromAttachmentURL = (attachmentURL) => {
  const urlObj = new URL(attachmentURL);
  const pathname = urlObj.pathname;
  const nameRegex = /\/([^\/]+)$/; // at the end select those which dont have '/' so thats it last,. pathname is path after base url and before query string's `?`
  const filename = nameRegex.exec(pathname)?.[1] ?? "";
  return filename;
};

// download media functions

// download attachments
const downloadAttachment = async (attachmentURL, channelID, attachmentID) => {
  const filename = parseNameFromAttachmentURL(attachmentURL);
  const destinationPathFile = path.join(
    ATTACHMENT_ROOT_FOLDER_LOCATION,
    ATTACHMENT_ROOT_FOLDER,
    channelID,
    attachmentID,
    filename
  );
  const destinationPathDirectory = path.join(
    ATTACHMENT_ROOT_FOLDER_LOCATION,
    ATTACHMENT_ROOT_FOLDER,
    channelID,
    attachmentID
  );

  fs.mkdirSync(destinationPathDirectory, { recursive: true });

  const isDownloadSuccessful = await httpsDownloadPromise(
    attachmentURL,
    destinationPathFile
  );

  return isDownloadSuccessful;
};

// this will setup folders for embeds and returns data necessary to start download later
const setupEmbedDownload = (embedURL) => {
  let url = new URL(embedURL);
  // extract original path behind proxy (this exclude https)
  const extractOriginalPathRegex = /https?\/(.+)/;

  // extracting path from pathname , if it doesnt contain http or https then simply using whole pathname
  const extractOriginalPath =
    extractOriginalPathRegex.exec(url.pathname)?.[1] ?? url.pathname;

  const extractOriginalPathArray = extractOriginalPath.split("/");
  const extractOriginalPathDirectory = extractOriginalPathArray
    .slice(0, -1)
    .join("/");

  const destinationPathDirectory = path.join(
    EMBEDS_ROOT_FOLDER_LOCATION,
    EMBEDS_ROOT_FOLDER,
    extractOriginalPathDirectory
  );
  const destinationPath = path.join(
    EMBEDS_ROOT_FOLDER_LOCATION,
    EMBEDS_ROOT_FOLDER,
    extractOriginalPath
  );

  fs.mkdirSync(destinationPathDirectory, { recursive: true });

  return destinationPath;
};

const downloadGuildIcon = async (firstguildInfo) => {
  const ICON_PATH_DIRECTORY = path.join(
    FILES_ROOT_FOLDER_LOCATION,
    FILES_ROOT_FOLDER,
    "icons",
    firstguildInfo.id
  );

  fs.mkdirSync(ICON_PATH_DIRECTORY, { recursive: true });

  const ICON_PATH = path.join(ICON_PATH_DIRECTORY, firstguildInfo.icon);

  const iconURL = `https://cdn.discordapp.com/icons/${firstguildInfo.id}/${firstguildInfo.icon}`;

  firstguildInfo["localIconPath"] = ICON_PATH;

  await httpsDownloadPromise(iconURL, ICON_PATH);
};

const setupAvatarsDownload = (member) => {
  const avatarID = member["userObj"].avatar;
  const avatarURL = `https://cdn.discordapp.com/avatars/${member.id}/${avatarID}`;

  const avatarPathDirectory = path.join(
    FILES_ROOT_FOLDER_LOCATION,
    FILES_ROOT_FOLDER,
    "avatars",
    member.id
  );
  const avatarPath = path.join(avatarPathDirectory, avatarID);

  fs.mkdirSync(avatarPathDirectory, { recursive: true });
  member["localAvatarPath"] = avatarPath;

  return { avatarPath, avatarURL };
};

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
    if (msgValue.attachments.size > 0) {
      msgValue["attachmentObjs"] = [];
      msgValue["attachmentsLocalPath"] = [];
      msgValue.attachments.forEach((attachment) => {
        msgValue["attachmentObjs"].push(attachment);

        attachmentObjs.push({
          attachmentURL: attachment.url,
          channelID: msgValue.channelId,
          attachmentID: attachment.id,
        });
        const destinationPathFile = path.join(
          ".",
          ATTACHMENT_ROOT_FOLDER,
          msgValue.channelId,
          attachment.id,
          attachment.name
        );

        msgValue["attachmentsLocalPath"].push(destinationPathFile);
      });
    }

    if (msgValue.embeds.length > 0) {
      msgValue["embedsLocalPath"] = [];
      msgValue.embeds.forEach((embed) => {
        if (embed.data?.thumbnail?.proxy_url) {
          const embedURL = embed.data.thumbnail.proxy_url;
          const embedDestinationPath = setupEmbedDownload(embedURL);
          embedsObjs.push({ embedDestinationPath, embedURL });
          msgValue["embedsLocalPath"].push(embedDestinationPath);
        }
      });
    }

    msgValue["authorDetails"] = {
      username: msgValue.author.username,
      displayname: msgValue.author.globalName,
    };

    messagesMap.set(msgKey, msgValue);
  });
};

// function to fetch and export messages of channel by channelID
// channel parameter is channelID here and client is instance of discord bot passed
const getMessagesOfChannel = async (channel, client) => {
  const channelMessagesPathDirectory = `${SERVER_BASE_DIRRECTORY}/messages`;

  const channelMessagesPath = `${channelMessagesPathDirectory}/${channel}.json`;
  const channelMessagesBinPathDirectory = `${SERVER_BASE_DIRRECTORY_BIN}/messages`;
  const channelMessagesBinPath = path.join(
    channelMessagesBinPathDirectory,
    `${channel}.db`
  );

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
    return;
  }

  pushToMessagesMap(message, messages, attachmentsObjs, embedsObjs);

  // as we can get maximum of last 100 messages so using loop to get them all 100 by 100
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
    await promiseSetTimeout(500);
  }

  console.log("messages fetched: ", messages.size);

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

  if (ENABLE_ATTACHMENT_DOWNLOAD) {
    for (let attachmentObj of attachmentsObjs) {
      await promiseSetTimeout(300);
      try {
        await downloadAttachment(
          attachmentObj.attachmentURL,
          attachmentObj.channelID,
          attachmentObj.attachmentID
        );
      } catch (err) {
        console.log("err with downloading attachment: ", err);
      }
    }
  }

  if (ENABLE_EMBED_DOWNLOAD) {
    for (let embedsObj of embedsObjs) {
      await promiseSetTimeout(100);
      try {
        await httpsDownloadPromise(
          embedsObj.embedURL,
          embedsObj.embedDestinationPath
        );
      } catch (err) {
        console.log("err with downloading embed: ", err);
      }
    }
  }

  await promiseSetTimeout(1000);
};

module.exports = {
  pushToMessagesMap,
  getMessagesOfChannel,
  downloadAttachment,
  setupAvatarsDownload,
  downloadGuildIcon,
};
