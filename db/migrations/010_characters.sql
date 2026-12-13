-- 010: characters for the Character Creator.
--
--   characters  one row per saved character: its owner, name, and the whole character as JSON
--               (the client's character shape: tags, stats, skills, gear, ...). The JSON is the
--               record; Name is copied out for listing. Private to the owner (admins can see all).
--
-- Safe to run twice. Undo: DROP TABLE characters;

CREATE TABLE IF NOT EXISTS characters (
    CharacterID  CHAR(36)     NOT NULL,
    OwnerUserID  INT          NOT NULL,
    Name         VARCHAR(120) NOT NULL,
    Data         MEDIUMTEXT   NOT NULL,
    CreatedAt    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (CharacterID),
    KEY ix_characters_owner (OwnerUserID),
    CONSTRAINT fk_characters_owner FOREIGN KEY (OwnerUserID) REFERENCES users (UserID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
