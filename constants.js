const configs = require("./config.json");

// variables
const SERVER_BASE_DIRRECTORY = `${configs.dataRootDir}/data/${configs.serverDirName}`;
const SERVER_BASE_DIRRECTORY_BIN = `${configs.dataRootDir}/dataBin/${configs.serverDirName}`;
// const SERVER_BASE_DIRRECTORY = "data/blaireServer";
// const SERVER_BASE_DIRRECTORY = "data/TruthPrivateServer";
// const SERVER_BASE_DIRRECTORY = "data/RealityHub";

const GUILD_ID = configs.guildID;
// const GUILD_ID = "1230064387298168852"; // testserver
// const GUILD_ID = "1179551101217935411"; // blaireGlare's server
// const GUILD_ID = "1173161412030365736"; // truthprivate server
// const GUILD_ID = "1172224254989836378"; // Reality Hub

const ATTACHMENT_ROOT_FOLDER = "files/attachments";
const ATTACHMENT_ROOT_FOLDER_LOCATION = `${configs.filesRootDir}`;

const EMBEDS_ROOT_FOLDER = "files/embeds";
const EMBEDS_ROOT_FOLDER_LOCATION = `${configs.filesRootDir}`;

const ENABLE_ATTACHMENT_DOWNLOAD = configs.toggles.downloadAttachment;
const ENABLE_EMBED_DOWNLOAD = configs.toggles.downloadEmbeds;
const ENABLE_AVATAR_DOWNLOAD = configs.toggles.downloadAvatars;

const FILES_ROOT_FOLDER = "files";
const FILES_ROOT_FOLDER_LOCATION = `${configs.filesRootDir}`;

const exportStatusEnums = { TEXT: "TEXT", BINARY: "BINARY" };
const exportstatus = configs.exportMode.toUpperCase();
// const exportstatus = exportStatusEnums.TEXT;

module.exports = {
  SERVER_BASE_DIRRECTORY,
  GUILD_ID,
  ATTACHMENT_ROOT_FOLDER,
  ENABLE_ATTACHMENT_DOWNLOAD,
  ATTACHMENT_ROOT_FOLDER_LOCATION,
  EMBEDS_ROOT_FOLDER,
  EMBEDS_ROOT_FOLDER_LOCATION,
  ENABLE_EMBED_DOWNLOAD,
  ENABLE_AVATAR_DOWNLOAD,
  FILES_ROOT_FOLDER,
  FILES_ROOT_FOLDER_LOCATION,
  SERVER_BASE_DIRRECTORY_BIN,
  exportStatusEnums,
  exportstatus,
};
