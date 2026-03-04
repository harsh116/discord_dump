# Discord Dump

Export your discord guild, channels and members information along with messages and their respective metadata to make migration or analyse efficiently.

### What does it do?
It uses discord bot to retrieve data and metadata of guild, channels,members and all messages of channels and export them in json and sqlite db. It also downloads attachments, embeds , avatars, icons, etc to their respective folders. It wont refetch messages once they are being fetched to be able to update files without doing a full refetch.
sqlite db dont preserve numeric fields due to undefined schema as table schema is created with first record and its data type cant be changed later

Eg: If initially the record contains a field editedTimeStamp which is integer but contains null so it cant determine actual datatype here due to its value null for now so all such fields are assigned its type as text. Main purpose was to view and later use it somewhere else but it can be solved by creating schema already when migrating to other or use for analysing.

### Why use it?
To preserve your chats and all the contents posted in server and thus migrate this later to another platform. Due to discord alarming change of  TOS and uncertainity of account getting locked out there should be a way to backup data along with its metadata offline and maybe use it migrate content elsewhere.

### Prerequisites
You will need Nodejs and npm installed in your system with nodejs version 20+. You may use nvm to manage multiple node versions  

### How to use it

#### Creating discord bot in their developer portal
1. Visit [link](https://discord.com/developers/applications) and create application.
2. In OAuth2 tab,select bot in scope and choose View Channels and then copy the url and save it somwhere as this url will be used to add bot to server.
3. In bot tab, get your tokenby resetting it and copy and save somewhere and then enable 2 gateway intents ie `Message Content Intent` (to read messages) and `Server Members Intent` (to get info of members)
4. Add bot to the server


#### Running program
```sh
git clone https://codeberg.org/broSahru/discordDump.git
cd discordDump
npm i
npm run start
```

### Configuration

Create a `.env` file and add your token like this

```txt
TOKEN=<YOUR_TOKEN>
```

When you run program initially it will throw an error about guildID not available which is alright. Before giving this error it will log id and name of servers bot installed in so copy your guild ID (server ID) and add this in property `guildID` in `config.json` file. Also give a name to serverDirectory folder too which can be your guild name

**Description**

- `dataRootDir`: root Directory where data and dataBin folder is stored. These folder will store the exported json and sqlite db files
- `guildID`: server ID
- `filesRootDir`: root directorty which stores folders attachments, avatars, embeds and icons.
- `serverDirName`: files will be in `data/<serverDirName>` so make sure to change it whenever changing guildID.
- `toggles.`
    - `downloadAttachment`: whether to download attachments or not
    - `downloadEmbeds`: whether to download embeds or not
    - `downloadAvatars`: whether to download avatars or not
    - `refetchMode` : if toggled on, it will refetch all messages. Useful if attachments or embeds were not downloaded or check for edited message. Make sure to toggle it off later.
    - `updateMode`: if toggled off it wont look for new content. useful to save bandwidth
    - `resumeDownloads`: if toggled on then it wont fetch new messages of channel and will just try to download those files which were not downloaded. it wont check hash, just filename 
- `mainToggles.`
    - `exportGuild`: if toggled off then guilds wont be exported
    - `exportChannels`: if toggled off then channels wont be exported
    - `exportMembers`: if toggled off then members wont be fetched and  exported
    - `exportAllThreads`: if toggled off then all threads function for export wont execute
    - `exportAllMessages`: if toggled off then function to fetch messages of all channels wont be executed
- `exportMode`: valid values are `text` and `binary` (Case insensitive). 
- `channelID`: if channelID is set then it will only fetch message of this channel only.
- `forumChannelID`: if forumChannelID is set then it will also fetch all messages of threads in this channel.
