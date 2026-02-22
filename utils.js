// basics

const Database = require("better-sqlite3");
const fs = require("fs");
const https = require("https");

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
        } catch (err) {
          console.log("err");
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
        res(false);
      });
  });
};

const checkIfTableExists = (db, tablename) => {
  const query = `SELECT name FROM sqlite_master WHERE type='table' AND name=?`;
  // Using a prepared statement with a placeholder (?) is crucial to prevent SQL injection.
  const row = db.prepare(query).get(tablename);
  return !!row; // Returns true if a row is found, false otherwise
};

// function to convert given json to sqlite db table
const jsonToSQL = (
  json = "",
  rootPath = ".",
  dbfilename = "db.db",
  tablename = "tablename",
  primaryKeyField,
  isAppendMode = false
) => {
  const originalSchemaPath = `${rootPath}/originalSchema.json`;
  const parsedSchemaPath = `${rootPath}/parsedSchema.json`;

  const jsonData = JSON.parse(json);
  const db = new Database(`${rootPath}/${dbfilename}`);

  // for performance reasons
  db.pragma("journal_mode = WAL");

  const isArray = Array.isArray(jsonData);

  let finalData = jsonData;

  // if not an array then converting to array
  if (!isArray) {
    finalData = Object.values(finalData);
  }

  // originalSchema will store data type of json properties and will be wrapped to its tablename property so its schema can be accessed by accessing tablename itself
  let originalSchemaWrapper = {};

  // parsedSchema will store sql data type like boolean will be integers, numbers will be numeric and rest others is text.
  let parsedSchemaWrapper = {};

  const originalSchema = {};
  const parsedSchema = {};

  // retrieving schema stored earlier
  if (fs.existsSync(originalSchemaPath)) {
    const value = JSON.parse(fs.readFileSync(originalSchemaPath));
    originalSchemaWrapper = value;
    Object.assign(originalSchema, value[tablename] ?? {});
  }

  if (fs.existsSync(parsedSchemaPath)) {
    const value = JSON.parse(fs.readFileSync(parsedSchemaPath));
    parsedSchemaWrapper = value;
    Object.assign(parsedSchema, value[tablename] ?? {});
  }

  // function to create table and setting constraint necessary
  const createTable = () => {
    if (finalData.length == 0) {
      return;
    }

    const firstData = finalData[0];
    if (typeof firstData != "object" || firstData === null) {
      throw new Error("invalid format");
    }

    // key value pair of fieldname and type, both are strings

    for (let key in firstData) {
      if (firstData[key] === null) {
        originalSchema[key] = "null";
      } else if (Array.isArray(firstData[key])) {
        originalSchema[key] = "array";
      } else {
        originalSchema[key] = typeof firstData[key];
      }
    }

    const sqlColumnsInfoArray = [];
    for (let colname in originalSchema) {
      // to check if current column name is of primary key or not
      const isPrimaryKey =
        primaryKeyField != undefined &&
        primaryKeyField != null &&
        primaryKeyField == colname;

      if (originalSchema[colname] == "number") {
        parsedSchema[colname] = "numeric";
      } else if (originalSchema[colname] == "boolean") {
        parsedSchema[colname] = "integer";

        // everything else is text as text can even store numbers too after being parsed to string so useful for nulls
      } else {
        parsedSchema[colname] = "text";
      }

      sqlColumnsInfoArray.push(
        `${colname} ${parsedSchema[colname]} ${
          isPrimaryKey ? "primary key" : ""
        }`
      );
    }

    const sqlCreateQuery = `create table  if not exists ${tablename} (
    ${sqlColumnsInfoArray.join(",")}
  );`;

    db.exec(sqlCreateQuery);
  };

  // function to insert a record in table
  const insertTable = (record) => {
    // checking validity of jsonstring passed
    if (typeof record != "object" || record == null) {
      throw new Error("invalid format");
    }

    for (let key in record) {
      // only add columns if they dont exist
      if (!Object.hasOwn(originalSchema, key)) {
        let newSqlColumnInfo = "";
        originalSchema[key] = typeof record[key];

        if (originalSchema[key] == "number") {
          parsedSchema[key] = "number";
        } else if (originalSchema[key] == "boolean") {
          parsedSchema[key] = "integer";
        } else {
          parsedSchema[key] = "text";
        }

        newSqlColumnInfo = `${key} ${parsedSchema[key]} `;

        db.exec(`alter table ${tablename} add column ${newSqlColumnInfo}`);
      }
    }

    const columns_string = Object.keys(record).join(",");

    const valuesArray = [];

    for (let column in record) {
      // if text
      if (parsedSchema[column] === "text") {
        // check if value is null or not
        if (record[column] === null) {
          valuesArray.push(null);
        }
        // if value is string then simply pushing it
        else if (typeof record[column] === "string") {
          valuesArray.push(record[column]);
        }
        // if its number or array or object it will be stringified accordingly
        else {
          valuesArray.push(JSON.stringify(record[column]));
        }
      }
      // if its boolean
      else if (parsedSchema[column] === "integer") {
        valuesArray.push(record[column] ? 1 : 0);

        // if its number
      } else {
        valuesArray.push(record[column]);
      }
    }

    const values_placeholders_string = new Array(valuesArray.length)
      .fill("?")
      .join(",");

    // inserting records at last
    const insertStatement = db.prepare(
      `insert into ${tablename} (${columns_string}) values (${values_placeholders_string}) `
    );

    insertStatement.run(...valuesArray);
  };

  if (!checkIfTableExists(db, tablename)) {
    createTable();
  } else {
    // if appendmode is not enabled then removing previous records
    if (!isAppendMode) {
      db.exec(`delete from ${tablename}`);
    }
  }

  for (let record of finalData) {
    insertTable(record);
  }

  originalSchemaWrapper[tablename] = originalSchema;
  parsedSchemaWrapper[tablename] = parsedSchema;

  fs.writeFileSync(originalSchemaPath, JSON.stringify(originalSchemaWrapper));
  fs.writeFileSync(parsedSchemaPath, JSON.stringify(parsedSchemaWrapper));

  console.log(`converted json to table ${tablename} in db ${dbfilename}`);

  db.close();
};

// function to get last record object from given table of db
const getLastRecordFromTable = (dbpath, tablename) => {
  const db = new Database(dbpath);

  try {
    if (!checkIfTableExists(db, tablename)) {
      console.log("cant select last record as table dont exist");
      return null;
    }
    const record = db
      .prepare(`select * from ${tablename} order by rowid desc limit 1`)
      .get();
    db.close();
    return record;
  } catch (err) {
    console.log("selecting last record err: ", err);
    return null;
  }
};

module.exports = {
  promiseSetTimeout,
  httpsDownloadPromise,
  jsonToSQL,
  getLastRecordFromTable,
};
