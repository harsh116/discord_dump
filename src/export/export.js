const fs = require("fs");

const {
  httpsDownloadPromise,
  jsonToSQL,
  combineMaps,
  errLogger,
} = require("../utils/utils");

const { setupAvatarsDownload, downloadGuildIcon } = require("./helpers");

const configs = require("../../config.json");

const {
  SERVER_BASE_DIRRECTORY,
  GUILD_ID,

  ENABLE_AVATAR_DOWNLOAD,
  SERVER_BASE_DIRRECTORY_BIN,
  exportstatus,
  exportStatusEnums,
} = require("../constants");
const { getMessagesOfChannel } = require("./getMessage");

const exportExtended = async (client) => {
  // creating base directories
  fs.mkdirSync(SERVER_BASE_DIRRECTORY, { recursive: true });
  fs.mkdirSync(SERVER_BASE_DIRRECTORY_BIN, { recursive: true });

  // getting info related to guilds in which this bot is installed
  const guildsInfo = client.guilds.cache.map((obj) => {
    return {
      id: obj.id,
      name: obj.name,
    };
  });

  // logging guild info so user can access guildID
  console.log("guilds: ", guildsInfo);

  // to check if guild id is provided or not
  if (!(GUILD_ID?.length > 0)) {
    throw new Error("guild id not there");
  }

  const customGUILD_ID = GUILD_ID ?? null;

  let firstguildInfo = null;

  // array of thread channel objs
  let archivedArray = [];

  try {
    // fetching guild info
    firstguildInfo = await client.guilds.fetch(customGUILD_ID);
  } catch (err) {
    console.log("error in fetching guilds info: ", err);
    errLogger.log("error in fetching guilds info: ", err);

    return;
  }

  //   this function will export guildsInfo in json form
  const exportGuildInfo = async () => {
    // if guild iconID exist then download icon
    if (firstguildInfo.icon) {
      await downloadGuildIcon(firstguildInfo);
    }

    // exporting contents to json
    fs.writeFileSync(
      `${SERVER_BASE_DIRRECTORY}/guild.json`,
      JSON.stringify(firstguildInfo)
    );
  };

  //   getting list of channels
  const channels = firstguildInfo.channels.cache;

  // function to export channels of the provided guildID
  const exportChannelInfo = () => {
    // as returned result is map collection so converting into plain js object first and then converting to json
    const jsonString = JSON.stringify(Object.fromEntries(channels));

    if (exportstatus === exportStatusEnums.TEXT) {
      fs.writeFileSync(`${SERVER_BASE_DIRRECTORY}/channels.json`, jsonString);
    } else if (exportstatus === exportStatusEnums.BINARY) {
      jsonToSQL(
        jsonString,
        SERVER_BASE_DIRRECTORY_BIN,
        "server.db",
        "channels",
        "id"
      );
    }
  };

  // function to export members list
  const exportMembersInfo = async () => {
    let members;
    const guild = await client.guilds.cache.get(customGUILD_ID);

    // fetching members info
    try {
      members = await guild.members.fetch();
    } catch (err) {
      console.log("error in fetching members:", err);
      return;
    }
    console.log(`Fetched ${members.size} members.`);

    // array to store avatars info
    const memberAvatars = [];

    // iterating through each member and adding custom object and also making prepparation for download of member's avatar
    members.forEach((member) => {
      member["userObj"] = { ...member.user };
      if (member["userObj"].avatar) {
        const { avatarPath, avatarURL } = setupAvatarsDownload(member);

        // dont push following for download if its already there and resume mode is on
        if (
          configs.toggles.resumeDownloads === true &&
          fs.existsSync(avatarPath)
        ) {
          return;
        }
        memberAvatars.push({ avatarPath, avatarURL });
      }
    });

    const jsonString = JSON.stringify(Object.fromEntries(members));

    // exporting in text or binary depending upon configuration
    if (exportstatus === exportStatusEnums.TEXT) {
      fs.writeFileSync(`${SERVER_BASE_DIRRECTORY}/members.json`, jsonString);
    } else if (exportstatus === exportStatusEnums.BINARY) {
      jsonToSQL(
        jsonString,
        SERVER_BASE_DIRRECTORY_BIN,
        "server.db",
        "members",
        "userId"
      );
    }

    // downloading avatars if enabled
    if (ENABLE_AVATAR_DOWNLOAD) {
      for (let memberAvatar of memberAvatars) {
        await httpsDownloadPromise(
          memberAvatar.avatarURL,
          memberAvatar.avatarPath
        );
      }
    }
  };

  const exportThreadInfoOfChannel = async (fetchedThreads, channelID) => {
    const threadDestinationpathDir = `${SERVER_BASE_DIRRECTORY}/threads`;
    const threadDestinationpathDir_bin = `${SERVER_BASE_DIRRECTORY_BIN}/threads`;

    const threadDestinationpath = `${threadDestinationpathDir}/${channelID}.json`;
    const threadDestinationpath_bin = `${threadDestinationpathDir_bin}/${channelID}.db`;

    let archivedArray = [];
    if (!configs.toggles.updateMode && fs.existsSync(threadDestinationpath)) {
      // archivedArray = JSON.parse(JSON.stringify(threadDestinationpath));
      return;
    }

    try {
      archivedArray = fetchedThreads;
      const archivedJson = JSON.stringify(archivedArray);

      fs.writeFileSync(threadDestinationpath, archivedJson);
    } catch (err) {
      console.log(`err in fetching thread from ${channelID} channel`, err);
      errLogger.log(`err in fetching thread from ${channelID} channel`, err);
    }
  };

  // exporting archived threads
  const exportThreadInfo = async () => {
    const threadDestinationpathDir = `${SERVER_BASE_DIRRECTORY}/threads`;
    const threadDestinationpathDir_bin = `${SERVER_BASE_DIRRECTORY_BIN}/threads`;

    fs.mkdirSync(threadDestinationpathDir, { recursive: true });
    fs.mkdirSync(threadDestinationpathDir_bin, { recursive: true });
    try {
      const channelsjsonString = JSON.stringify(Object.fromEntries(channels));
      const channelsArray = Object.values(JSON.parse(channelsjsonString));

      for (let channelObj of channelsArray) {
        // threads will only be in text channels and forum channels
        if (channelObj["type"] != 0 && channelObj["type"] != 15) {
          continue;
        }

        const channel = await client.channels.fetch(channelObj.id);
        const archived = await channel.threads.fetchArchived();

        const archivedArray = Array.from(archived.threads.values());

        await exportThreadInfoOfChannel(archivedArray, channelObj.id);
      }
    } catch (err) {
      console.log("err in getting archived threads: ", err);
      errLogger.log("err in getting archived threads: ", err);
    }
  };

  const getMessages = async () => {
    // as channels is collection so looping through keys here
    for (let channel of channels.keys()) {
      await getMessagesOfChannel(channel, client);
    }

    // getting messages from thread
    for (let channel of archivedArray) {
      await getMessagesOfChannel(channel.id, client);
    }
  };

  // function to loop through all archived threads of channel page by page and returning it
  // return archived threads map
  const getArchivedThreads = async (channel) => {
    let threads = new Map();
    let lastThread = null;

    do {
      const options = {
        limit: 25,
        ...(lastThread && { before: lastThread.createdTimestamp }),
      }; // Adjust limit to 100 or whatever number suits you

      const fetchedThreads = await channel.threads.fetchArchived(options);
      threads = combineMaps(threads, fetchedThreads.threads);

      // Update the lastThread to the one with the highest ID to paginate correctly
      lastThread = fetchedThreads.threads.last();
    } while (lastThread); // Repeat until no more threads are found

    return threads;
  };

  // function to return all thread IDs including cache one too
  const getThreadChannelsIDFromChannel = async (channelID) => {
    const threadDestinationpathDir = `${SERVER_BASE_DIRRECTORY}/threads`;
    const threadDestinationpathDir_bin = `${SERVER_BASE_DIRRECTORY_BIN}/threads`;

    fs.mkdirSync(threadDestinationpathDir, { recursive: true });
    fs.mkdirSync(threadDestinationpathDir_bin, { recursive: true });

    const threadDestinationpath = `${threadDestinationpathDir}/${channelID}.json`;

    let allThreads = [];

    if (!configs.toggles.updateMode) {
      allThreads = JSON.parse(fs.readFileSync(threadDestinationpath));
    } else {
      const channel = await client.channels.fetch(channelID);

      const archivedThreads = await getArchivedThreads(channel);

      const activeData = await channel.threads.fetchActive();
      const activeThreads = activeData.threads;

      const allThreadsMaps = combineMaps(activeThreads, archivedThreads);

      allThreads = Array.from(allThreadsMaps.values());

      await exportThreadInfoOfChannel(allThreads, channelID);
    }

    const allThreadIDs = allThreads.map((thread) => thread.id);

    console.log("allthreadsids: ", allThreadIDs);

    return allThreadIDs;
  };

  // function to get messages of all threads of a forum channel
  const getMessagesFromForumChannel = async (channelID) => {
    const threadChannelIds = await getThreadChannelsIDFromChannel(channelID);

    for (let threadChannelId of threadChannelIds) {
      await getMessagesOfChannel(threadChannelId, client);
    }
  };

  return {
    getMessages,
    exportThreadInfo,
    exportChannelInfo,
    exportGuildInfo,
    exportMembersInfo,
    getMessagesFromForumChannel,
  };
};

module.exports = { exportExtended };
