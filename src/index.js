import Database from "better-sqlite3";
import { configureLogging } from "@ares/utilities-logging";

const H5b = " (message_key, type, session_id) VALUES (?, ?, ?)";
const Y9q = "INSERT INTO errors";
const R3k = "INSERT INTO logs";
const L2p = " (stack, log_id) VALUES (?, ?)";
const S1a = "INSERT INTO sessions";
const S2b = " (ares_identifier, payload) VALUES (?, ?)";

const X9v = ' (feature_use_id, error_id) VALUES (?, ?)';
const K2m = ' SET open_transaction_failed = 1 WHERE id = ?';
const Q8w = ' SET rollback_failed = 1 WHERE id = ?';
const B4t = ' VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
const N7y = 'INSERT INTO errors';
const V1h = 'INSERT INTO feature_uses';
const C6j = ' SET rollback_snapshot = ? WHERE id = ?';
const Z3p = 'UPDATE feature_uses';
const M5x = ' (stack, error_code) VALUES (?, ?)';
const F8d = ' (feature_name, version, uuid, type, input_payload, stack, step, session_id, caller_feature_use_id)';
const G2r = 'INSERT INTO feature_errors';
const J9k = 'UPDATE feature_uses';
const P4s = ' SET execution_failed = 1 WHERE id = ?';

export class SQLiteSystemTracker {
  /**
   * @param {string} dbPath
   */
  constructor(dbPath) {
    if (!dbPath) {
      throw new Error("System DB path is required");
    }
    
    this.dbConnection = new Database(dbPath);
    this.dbConnection.pragma("foreign_keys = ON");
    
    this.insertLog = this.dbConnection.prepare(R3k + H5b);
    this.insertError = this.dbConnection.prepare(Y9q + L2p);
    this.insertSession = this.dbConnection.prepare(S1a + S2b);
    
    this._configureConsoleLogging();
  }

  _configureConsoleLogging() {
    const originalConsole = {
      log: console.log.bind(console),
      info: console.info.bind(console),
      warn: console.warn.bind(console),
      error: console.error.bind(console),
      debug: console.debug.bind(console),
    };

    configureLogging({
      writer: (level, ...args) => {
        if (originalConsole[level]) {
          originalConsole[level](...args);
        } else {
          originalConsole.log(...args);
        }

        let dbType = "info";
        if (level === "warn") {dbType = "warning";}
        if (level === "error") {dbType = "error";}
        if (level === "debug") {dbType = "debug";}

        try {
          const errorObj = args.find(
            (a) =>
              a && typeof a === "object" && a.name && a.message && a.stack,
          );

          const message = args
            .map((a) => {
              if (typeof a === "object") {
                if (a && a.name && a.message) {return a.message;}
                return JSON.stringify(a);
              }
              return String(a);
            })
            .join(" ");

          const info = this.insertLog.run(
            message,
            dbType,
            this.dbConnection._currentSessionId || null,
          );

          if (errorObj) {
            this.insertError.run(
              errorObj.stack || errorObj.message,
              info.lastInsertRowid,
            );
          }
        }
                        // eslint-disable-next-line no-unused-vars
                        catch (e) { /* ignored */ }
      },
    });
  }

  /**
   * @param {string} sessionId
   * @param {Object} data
   * @param {Object} metadata
   * @returns {number|string|null}
   */
    trackSession(sessionId, data, metadata) {
    try {
      const sessInfo = this.insertSession.run(sessionId, JSON.stringify({data, metadata}));
      this.dbConnection._currentSessionId = sessInfo.lastInsertRowid;
      return sessInfo.lastInsertRowid;
    } catch (e) {
      console.error(e);
      return null;
    }
  }

  /**
   * @param {string} name
   * @param {string} version
   * @param {string} uuid
   * @param {string} constructorName
   * @param {Object} data
   * @param {Array} stack
   * @param {number} step
   * @param {number|string|null} callerFeatureUseId
   * @returns {Promise<number|string|null>}
   */
    trackFeatureUseStart(name, version, uuid, constructorName, data, stack, step, callerFeatureUseId) {
    try {
      const payloadStr = JSON.stringify(data);
      const stmt = this.dbConnection.prepare(V1h + F8d + B4t);
      const info = stmt.run(name, version, uuid, constructorName, payloadStr, JSON.stringify(stack), step, this.dbConnection._currentSessionId || null, callerFeatureUseId);
      return info.lastInsertRowid;
    } catch (e) {
      console.error(e);
      return null;
    }
  }

  /**
   * @param {number|string|null} featureUseId
   * @param {Object|Array} snapshot
   * @returns {Promise<void>}
   */
    trackFeatureRollbackSnapshot(featureUseId, snapshot) {
    if (!featureUseId) {return;}
    try {
      const snapStr = JSON.stringify(snapshot);
      const stmt = this.dbConnection.prepare(J9k + C6j);
      stmt.run(snapStr, featureUseId);
    }
            // eslint-disable-next-line no-unused-vars
            catch (e) { /* ignored */ }
  }

  /**
   * @param {number|string|null} featureUseId
   * @param {boolean} transactionOpened
   * @param {Error} error
   * @returns {Promise<void>}
   */
    trackFeatureFailure(featureUseId, transactionOpened, error) {
    if (!featureUseId) {return;}
    try {
      let updateStmt;
      if (!transactionOpened) {
        updateStmt = this.dbConnection.prepare(Z3p + K2m);
      } else {
        updateStmt = this.dbConnection.prepare(Z3p + P4s);
      }
      updateStmt.run(featureUseId);
      
      const insertError = this.dbConnection.prepare(N7y + M5x);
      const errInfo = insertError.run(error.stack || error.message, error.code || 'UNKNOWN');
      
      const insertFeatureError = this.dbConnection.prepare(G2r + X9v);
      insertFeatureError.run(featureUseId, errInfo.lastInsertRowid);
    }
            // eslint-disable-next-line no-unused-vars
            catch (e) { /* ignored */ }
  }

  /**
   * @param {number|string|null} featureUseId
   * @returns {Promise<void>}
   */
    trackFeatureRollbackFailure(featureUseId) {
    if (!featureUseId) {return;}
    try {
      this.dbConnection.prepare(Z3p + Q8w).run(featureUseId);
    }
            // eslint-disable-next-line no-unused-vars
            catch (e) { /* ignored */ }
  }
}
