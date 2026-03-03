const configs = require("../../config.json");

const { exportExtended } = require("./export");

const { getMessagesOfChannel } = require("./getMessage");

const exportData = async (client) => {
  const {
    getMessages,
    exportThreadInfo,
    exportChannelInfo,
    exportGuildInfo,
    exportMembersInfo,
    getMessagesFromForumChannel,
  } = await exportExtended(client);

  await exportGuildInfo();
  exportChannelInfo();
  await exportThreadInfo();
  await exportMembersInfo();

  //   if channelID is provided then get messages of single channel otherwise get messages of all channels
  if (configs.channelID?.length > 0) {
    await getMessagesOfChannel(configs.channelID, client);
  } else {
    await getMessages();
  }

  //   if forum channelID is provided then get messages of all threads in this channel
  if (configs.forumChannelID?.length > 0) {
    await getMessagesFromForumChannel(configs.forumChannelID);
  }

};

module.exports = { exportData };
