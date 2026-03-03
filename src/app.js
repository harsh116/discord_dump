const { Client, GatewayIntentBits } = require("discord.js");

const { exportData } = require("./export/export_main");
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // Required to fetch all members
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const dotenv = require("dotenv");
const { errorLogFilePath } = require("./constants");
dotenv.config();

function main() {
  console.log("cwd: ", process.cwd());
  console.log("logs folder: ", errorLogFilePath);

  // as soon as bot is connected following actions will take place
  client.on("ready", async () => {
    console.log(`Logged in as ${client.user.tag}!`);

    try {
      await exportData(client);
    } catch (err) {
      console.log("some error in exporting: ", err);
    }

    console.log("export complete");
  });

  client.on("messageCreate", async (msg) => {
    try {
      // Check if the message is from a user and not a bot
      if (msg.author.bot) {
        return;
      }

      if (msg.content === "ping") {
        msg.reply("pong");
      }
    } catch (err) {
      console.log("err: ", err);
    }
  });

  client.login(process.env.TOKEN);
}

main();
