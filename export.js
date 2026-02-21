const fs = require("fs");

const {
  promiseSetTimeout,
  httpsDownloadPromise,
  jsonToSQL,
} = require("./utils");

const {
  getMessagesOfChannel,
  setupAvatarsDownload,
  downloadGuildIcon,
} = require("./helpers");

const configs = require("./config.json");

const {
  SERVER_BASE_DIRRECTORY,
  GUILD_ID,
  ENABLE_AVATAR_DOWNLOAD,
  SERVER_BASE_DIRRECTORY_BIN,
  exportstatus,
  exportStatusEnums,
} = require("./constants");

const exportData = async (client) => {
  fs.mkdirSync(SERVER_BASE_DIRRECTORY, { recursive: true });
  fs.mkdirSync(SERVER_BASE_DIRRECTORY_BIN, { recursive: true });

  //   getting info related to guilds in which this bot is installed
  const guildsInfo = client.guilds.cache.map((obj) => {
    return {
      id: obj.id,
      name: obj.name,
    };
  });

  // logging guild info so user can access guildID
  console.log("guilds: ", guildsInfo);

  // const firstGuildID = guildsInfo?.[1].id ?? null;

  // to check if guild id is provided or not
  if (!(GUILD_ID?.length > 0)) {
    throw new Error("guild id not there");
  }

  const customGUILD_ID = GUILD_ID ?? null;

  let firstguildInfo = null;

  try {
    // fetching guild info
    firstguildInfo = await client.guilds.fetch(customGUILD_ID);
  } catch (err) {
    console.err("error in fetching guilds info: ", err);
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

  const guild = await client.guilds.cache.get(customGUILD_ID);

  // function to export members list
  const exportMembersInfo = async () => {
    let members;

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

  const getMessages = async () => {
    // as channels is collection so looping through keys here
    for (let channel of channels.keys()) {
      await getMessagesOfChannel(channel, client);
    }
  };

  await exportGuildInfo();
  exportChannelInfo();
  await exportMembersInfo();

  //   if channelID is provided then get messages of single channel otherwise get messages of all channels
  if (configs.channelID?.length > 0) {
    await getMessagesOfChannel(configs.channelID, client);
    await promiseSetTimeout(1000);
  } else {
    await getMessages();
  }
};

module.exports = { exportData };
