const fs = require("fs");
const path = require("path");

const {
  promiseSetTimeout,
  httpsDownloadPromise,
  errLogger,
} = require("../utils/utils");

const {
  ATTACHMENT_ROOT_FOLDER,
  ENABLE_ATTACHMENT_DOWNLOAD,
  ATTACHMENT_ROOT_FOLDER_LOCATION,
  EMBEDS_ROOT_FOLDER_LOCATION,
  EMBEDS_ROOT_FOLDER,
  ENABLE_EMBED_DOWNLOAD,
  FILES_ROOT_FOLDER_LOCATION,
  FILES_ROOT_FOLDER,
} = require("../constants");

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

// function to get attachment data and push into array which will be later used for downloading
const generateAttachmentObjs = (
  msgValue,
  attachmentObjs,
  redownloadMode = true
) => {
  if (msgValue.attachments.size > 0) {
    msgValue["attachmentObjs"] = [];
    msgValue["attachmentsLocalPath"] = [];
    msgValue.attachments.forEach((attachment) => {
      msgValue["attachmentObjs"].push(attachment);

      const destinationPathFile = path.join(
        ".",
        ATTACHMENT_ROOT_FOLDER,
        msgValue.channelId,
        attachment.id,
        attachment.name
      );

      if (!redownloadMode && fs.existsSync(destinationPathFile)) {
        return;
      }

      attachmentObjs.push({
        attachmentURL: attachment.url,
        channelID: msgValue.channelId,
        attachmentID: attachment.id,
      });

      msgValue["attachmentsLocalPath"].push(destinationPathFile);
    });
  }
};

// function to get embed thumbnail data and push into array which will be later used for downloading
// as both cases referencs are passed so values in objects and array will be changed
const generateEmbedsObj = (msgValue, embedsObjs, redownloadMode = true) => {
  if (msgValue.embeds.length > 0) {
    msgValue["embedsLocalPath"] = [];
    msgValue.embeds.forEach((embed) => {
      const embedData = embed.data ? embed.data : embed;

      if (embedData?.thumbnail?.proxy_url) {
        const embedURL = embedData.thumbnail.proxy_url;

        const embedDestinationPath = setupEmbedDownload(embedURL);

        if (!redownloadMode && fs.existsSync(embedDestinationPath)) {
          return;
        }
        embedsObjs.push({ embedDestinationPath, embedURL });
        msgValue["embedsLocalPath"].push(embedDestinationPath);
      }
    });
  }
};

// start downloading attachments from array sequentially
async function downloadAttachments(attachmentsObjs) {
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
        errLogger.log("err with downloading attachment: ", err);
      }
    }
  }
}

// start downloading embeds thumbnails from array sequentially
async function downloadEmbeds(embedsObjs) {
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
        errLogger.log("err with downloading embed: ", err);
      }
    }
  }
}

// function to resume downloading of attachments and embed thumbnails of remaining one, invoked  when relevant toggle is on
const resumeDownloads = async (channelMessagesPath) => {
  {
    const messagesArray = JSON.parse(fs.readFileSync(channelMessagesPath));

    const remainingAttachmentObjs = [];
    //object containing  embedurl and embedpath
    const remainingEmbedObjs = [];

    for (let message of messagesArray) {
      generateAttachmentObjs(message, remainingAttachmentObjs, false);
      generateEmbedsObj(message, remainingEmbedObjs, false);
    }

    await downloadAttachments(remainingAttachmentObjs);
    await downloadEmbeds(remainingEmbedObjs);
  }
};

module.exports = {
  setupEmbedDownload,
  downloadAttachment,
  setupAvatarsDownload,
  downloadGuildIcon,
  generateAttachmentObjs,
  generateEmbedsObj,
  downloadAttachments,
  downloadEmbeds,
  resumeDownloads,
};
