import { SQLiteSystemTracker } from './index.js';
import Database from 'better-sqlite3';

jest.mock('better-sqlite3');

describe('SQLiteSystemTracker', () => {
    let mockDbConnection;
    let mockStatement;

    beforeEach(() => {
        mockStatement = {
            run: jest.fn().mockReturnValue({ lastInsertRowid: 1 })
        };

        mockDbConnection = {
            pragma: jest.fn(),
            prepare: jest.fn().mockReturnValue(mockStatement)
        };

        Database.mockImplementation(() => mockDbConnection);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('should throw if dbPath is not provided', () => {
        expect(() => new SQLiteSystemTracker()).toThrow('System DB path is required');
    });

    it('should initialize connection and prepare statements', () => {
        // eslint-disable-next-line no-unused-vars
        const tracker = new SQLiteSystemTracker(':memory:');
        expect(Database).toHaveBeenCalledWith(':memory:');
        expect(mockDbConnection.pragma).toHaveBeenCalledWith('foreign_keys = ON');
        expect(mockDbConnection.prepare).toHaveBeenCalled();
    });

    it('should track session and return id', async () => {
        const tracker = new SQLiteSystemTracker(':memory:');
        const id = await tracker.trackSession('test-session', { foo: 'bar' }, {});
        expect(id).toBe(1);
        expect(mockStatement.run).toHaveBeenCalledWith('test-session', expect.any(String));
    });

    it('should track feature use start', async () => {
        const tracker = new SQLiteSystemTracker(':memory:');
        const id = await tracker.trackFeatureUseStart('FeatName', '1.0', 'uuid', 'Constructor', {}, [], 1, null);
        expect(id).toBe(1);
        expect(mockStatement.run).toHaveBeenCalled();
    });

    it('should track feature rollback snapshot', async () => {
        const tracker = new SQLiteSystemTracker(':memory:');
        await tracker.trackFeatureRollbackSnapshot(1, { snap: true });
        expect(mockStatement.run).toHaveBeenCalledWith(JSON.stringify({ snap: true }), 1);
    });

    it('should track feature failure with open transaction', async () => {
        const tracker = new SQLiteSystemTracker(':memory:');
        const err = new Error('Test Error');
        await tracker.trackFeatureFailure(1, true, err);
        // It prepares 3 statements (update feature, insert error, insert feature error)
        expect(mockStatement.run).toHaveBeenCalled();
    });

    it('should track feature failure with closed transaction', async () => {
        const tracker = new SQLiteSystemTracker(':memory:');
        const err = new Error('Test Error');
        await tracker.trackFeatureFailure(1, false, err);
        expect(mockStatement.run).toHaveBeenCalled();
    });

    it('should track rollback failure', async () => {
        const tracker = new SQLiteSystemTracker(':memory:');
        await tracker.trackFeatureRollbackFailure(1);
        expect(mockStatement.run).toHaveBeenCalledWith(1);
    });
});
