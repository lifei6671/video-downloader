-- Local UI history, independent of immutable remote records and worker recovery payloads.
CREATE TABLE IF NOT EXISTS backup_operation_events(
 id INTEGER PRIMARY KEY,
 operation_id TEXT NOT NULL REFERENCES backup_operations(operation_id) ON DELETE CASCADE,
 at INTEGER NOT NULL, state TEXT NOT NULL, phase TEXT NOT NULL, error TEXT,
 snapshot INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS backup_events_operation ON backup_operation_events(operation_id,id);
INSERT INTO backup_operation_events(operation_id,at,state,phase,error,snapshot)
 SELECT operation_id,COALESCE(updated_at,created_at),state,phase,last_error,1 FROM backup_operations o
 WHERE NOT EXISTS(SELECT 1 FROM backup_operation_events e WHERE e.operation_id=o.operation_id);
CREATE TRIGGER IF NOT EXISTS backup_event_insert AFTER INSERT ON backup_operations BEGIN
 INSERT INTO backup_operation_events(operation_id,at,state,phase,error)
 VALUES(NEW.operation_id,NEW.created_at,NEW.state,NEW.phase,NEW.last_error);
END;
CREATE TRIGGER IF NOT EXISTS backup_event_state AFTER UPDATE OF state,phase,last_error ON backup_operations
 WHEN OLD.state IS NOT NEW.state OR OLD.phase IS NOT NEW.phase OR OLD.last_error IS NOT NEW.last_error BEGIN
 INSERT INTO backup_operation_events(operation_id,at,state,phase,error)
 VALUES(NEW.operation_id,unixepoch(),NEW.state,NEW.phase,NEW.last_error);
END;
CREATE TRIGGER IF NOT EXISTS backup_event_transfer AFTER UPDATE OF progress_started ON backup_operation_display
 WHEN NEW.progress_started=1 AND OLD.progress_started IS NOT 1 BEGIN
 INSERT INTO backup_operation_events(operation_id,at,state,phase,error)
 VALUES(NEW.operation_id,unixepoch(),NEW.state,'transferring',NEW.last_error);
END;
CREATE TRIGGER IF NOT EXISTS backup_event_attempt AFTER UPDATE OF state ON backup_operations
 WHEN NEW.state='running' AND OLD.state<>'running' AND NEW.kind IN ('upload','restore') BEGIN
 UPDATE backup_operation_display SET progress_started=0 WHERE operation_id=NEW.operation_id;
END;
