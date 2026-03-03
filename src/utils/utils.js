// basics

const fs = require("fs");
const https = require("https");

const { logRootPath, errorLogFilePath } = require("../constants");

class Logger {
  constructor(path) {
    this.path = path;
    fs.mkdirSync(logRootPath, { recursive: true });
  }

  log = (...arr) => {
    let resultString = "";

    //logging timestamp too
    const date = new Date();

    const timeString = date.toLocaleString();
    resultString += timeString + "\t";
    for (let ele of arr) {
      resultString += JSON.stringify(ele) + "\t";
    }
    resultString += "\n";

    fs.appendFileSync(this.path, resultString);
  };
}

const errLogger = new Logger(errorLogFilePath);

// sync wait
const promiseSetTimeout = (time) => {
  return new Promise((res, rej) => {
    setTimeout(res, time);
  });
};

// download a file from remote url to local destination path
const httpsDownloadPromise = (fileUrl, destinationPath) => {
  return new Promise((res, rej) => {
    https
      .get(fileUrl, (response) => {
        let file;
        try {
          // checking if destination path is directory as this error will stop execution thread altogether
          if (
            fs.existsSync(destinationPath) &&
            fs.statSync(destinationPath).isDirectory()
          ) {
            rej("desintation path is a directory");
            return;
          }
          file = fs.createWriteStream(destinationPath);
          file.on("error", (err) => {
            console.log("writestrean err: ", err);
            errLogger.log("writestrean err: ", err);
            rej(err);
          });
        } catch (err) {
          console.log("err");
          errLogger.log("err: ");
          rej(err);
        }
        // Check if the request was successful (status code 200)
        if (response.statusCode !== 200) {
          console.error(`Download failed, status code: ${response.statusCode}`);
          file.close(); // Close the write stream
          fs.unlink(destinationPath, () => {}); // Delete the partial file
          res(false);
          return;
        }

        // Pipe the response stream to the file stream
        response.pipe(file);

        // Event listener for when the download is complete
        file.on("finish", () => {
          file.close();
          console.log("Download Completed!");
          res(true);
        });
      })
      .on("error", (err) => {
        // Handle network errors
        fs.unlink(destinationPath, () => {}); // Delete the partial file on error
        console.error("Error during download:", err.message);
        errLogger.log("Error during download:", err.message);
        res(false);
      });
  });
};

// function to concat 2 maps
function combineMaps(map1, map2) {
  let combinedMap = new Map([...map1]);

  map2.forEach((value, key) => {
    combinedMap.set(key, value);
  });

  return combinedMap;
}

module.exports = {
  promiseSetTimeout,
  httpsDownloadPromise,
  combineMaps,
  errLogger,
};
