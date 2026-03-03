const fs = require("fs");

const configs = require("../config.json");

const {
  SERVER_BASE_DIRRECTORY,
  SERVER_BASE_DIRRECTORY_BIN,
} = require("./constants");

const { jsonToSQL } = require("./utils/utils");

const main = () => {
  try {
    fs.mkdirSync(`${SERVER_BASE_DIRRECTORY_BIN}/messages`, { recursive: true });

    // converting members.json to db
    const convertMembersToDb = () => {
      const membersJsonString = fs.readFileSync(
        `${SERVER_BASE_DIRRECTORY}/members.json`
      );
      jsonToSQL(
        membersJsonString,
        SERVER_BASE_DIRRECTORY_BIN,
        "server.db",
        "members",
        "userId"
      );
    };

    // converting channels.json to db
    const convertChannelsToDb = () => {
      const channelsJsonString = fs.readFileSync(
        `${SERVER_BASE_DIRRECTORY}/channels.json`
      );
      jsonToSQL(
        channelsJsonString,
        SERVER_BASE_DIRRECTORY_BIN,
        "server.db",
        "channels",
        "id"
      );
    };

    // convert fragmaneted json threads data into single table of db
    const convertThreadsToDb = () => {
      const threadsJsonFiles = fs.readdirSync(
        `${SERVER_BASE_DIRRECTORY}/threads`
      );

      const dbpath = `${SERVER_BASE_DIRRECTORY_BIN}`;
      let threadsArray = [];
      for (let threadsJsonFile of threadsJsonFiles) {
        const filenameRegex = /(.+)\.json/;
        const filename = filenameRegex.exec(threadsJsonFile)?.[1];

        if (filename) {
          const jsonString = fs.readFileSync(
            `${SERVER_BASE_DIRRECTORY}/threads/${threadsJsonFile}`
          );

          threadsArray = threadsArray.concat(JSON.parse(jsonString));
        }
      }

      const combinedJSONString = JSON.stringify(threadsArray);

      try {
        jsonToSQL(combinedJSONString, dbpath, `threads.db`, "threads", "id");
      } catch (err) {
        console.log(`problem with converting json to ${dbpath}: `, err);
      }
    };

    // convert each messages json into its own respective db file
    const convertMessagesToDb = () => {
      const messagesJsonFiles = fs.readdirSync(
        `${SERVER_BASE_DIRRECTORY}/messages`
      );

      for (let messagesJsonFile of messagesJsonFiles) {
        // console.log(messagesJsonFile);
        const filenameRegex = /(.+)\.json/;
        const filename = filenameRegex.exec(messagesJsonFile)?.[1];

        if (filename) {
          const jsonString = fs.readFileSync(
            `${SERVER_BASE_DIRRECTORY}/messages/${messagesJsonFile}`
          );

          const dbpath = `${SERVER_BASE_DIRRECTORY_BIN}/messages`;

          // do not reconvert from json if update mode is false
          if (configs.toggles.updateMode && fs.existsSync(dbpath)) {
            continue;
          }

          try {
            jsonToSQL(jsonString, dbpath, `${filename}.db`, "messages", "id");
          } catch (err) {
            console.log(`problem with converting json to ${dbpath}: `, err);
          }
        }
      }
    };

    convertMembersToDb();
    convertChannelsToDb();
    convertThreadsToDb();
    convertMessagesToDb();
  } catch (err) {
    console.log("some err: ", err);
  }
};

main();
