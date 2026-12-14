-- 011: campaigns. A GM (the campaign's creator) invites players; players submit gear they built,
-- and the GM approves it onto the campaign's gear list; each character is in at most one campaign.
--
--   campaigns          one row per campaign; GMUserID is its creator, who runs it.
--   campaign_members   who's in it, the GM included.
--   campaign_invites   invitations by email. Only the token's SHA-256 is stored. Status: pending,
--                      accepted, declined, revoked. An expired pending invite simply stops working.
--   campaign_gear      one row per submission. ItemID is a frozen copy of the player's item (an
--                      item row with no owner, so nobody can edit it), made when it's submitted;
--                      SourceItemID is the player's own item it was copied from. Status: pending,
--                      approved, rejected, withdrawn, superseded (a newer version was approved),
--                      removed (the GM took it off the list).
--   characters.CampaignID   the campaign a character is in (at most one).
--
-- Safe to run twice. Undo: ALTER TABLE characters DROP FOREIGN KEY fk_characters_campaign,
-- DROP COLUMN CampaignID; DROP TABLE campaign_gear, campaign_invites, campaign_members, campaigns;

CREATE TABLE IF NOT EXISTS campaigns (
    CampaignID   CHAR(36)     NOT NULL,
    Name         VARCHAR(120) NOT NULL,
    Description  TEXT         NULL,
    GMUserID     INT          NOT NULL,
    CreatedAt    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (CampaignID),
    KEY ix_campaigns_gm (GMUserID),
    CONSTRAINT fk_campaigns_gm FOREIGN KEY (GMUserID) REFERENCES users (UserID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS campaign_members (
    CampaignID   CHAR(36)     NOT NULL,
    UserID       INT          NOT NULL,
    JoinedAt     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (CampaignID, UserID),
    KEY ix_campaign_members_user (UserID),
    CONSTRAINT fk_campaign_members_campaign FOREIGN KEY (CampaignID) REFERENCES campaigns (CampaignID) ON DELETE CASCADE,
    CONSTRAINT fk_campaign_members_user FOREIGN KEY (UserID) REFERENCES users (UserID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS campaign_invites (
    InviteID         CHAR(36)     NOT NULL,
    CampaignID       CHAR(36)     NOT NULL,
    Email            VARCHAR(254) NOT NULL,
    TokenHash        CHAR(64)     NOT NULL,
    InvitedByUserID  INT          NOT NULL,
    Status           VARCHAR(10)  NOT NULL DEFAULT 'pending',
    CreatedAt        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ExpiresAt        DATETIME     NOT NULL,
    RespondedAt      DATETIME     NULL,
    PRIMARY KEY (InviteID),
    UNIQUE KEY uq_campaign_invites_token (TokenHash),
    KEY ix_campaign_invites_email (Email, Status),
    KEY ix_campaign_invites_campaign (CampaignID, Status),
    KEY ix_campaign_invites_inviter (InvitedByUserID, CreatedAt),
    CONSTRAINT fk_campaign_invites_campaign FOREIGN KEY (CampaignID) REFERENCES campaigns (CampaignID) ON DELETE CASCADE,
    CONSTRAINT fk_campaign_invites_inviter FOREIGN KEY (InvitedByUserID) REFERENCES users (UserID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS campaign_gear (
    GearID             CHAR(36)     NOT NULL,
    CampaignID         CHAR(36)     NOT NULL,
    ItemID             VARCHAR(50)  NOT NULL,
    SourceItemID       VARCHAR(50)  NULL,
    SubmittedByUserID  INT          NULL,
    Status             VARCHAR(12)  NOT NULL DEFAULT 'pending',
    ReviewNote         VARCHAR(500) NULL,
    SubmittedAt        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ReviewedAt         DATETIME     NULL,
    PRIMARY KEY (GearID),
    UNIQUE KEY uq_campaign_gear_item (ItemID),
    KEY ix_campaign_gear_campaign (CampaignID, Status),
    KEY ix_campaign_gear_source (CampaignID, SourceItemID),
    CONSTRAINT fk_campaign_gear_campaign FOREIGN KEY (CampaignID) REFERENCES campaigns (CampaignID) ON DELETE CASCADE,
    CONSTRAINT fk_campaign_gear_item FOREIGN KEY (ItemID) REFERENCES item (ItemID) ON DELETE CASCADE,
    CONSTRAINT fk_campaign_gear_submitter FOREIGN KEY (SubmittedByUserID) REFERENCES users (UserID) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

SET @has_campaign = (SELECT COUNT(*) FROM information_schema.COLUMNS
                      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'characters' AND COLUMN_NAME = 'CampaignID');
SET @sql = IF(@has_campaign, 'DO 0',
    'ALTER TABLE characters ADD COLUMN CampaignID CHAR(36) NULL DEFAULT NULL AFTER OwnerUserID,
         ADD KEY ix_characters_campaign (CampaignID),
         ADD CONSTRAINT fk_characters_campaign FOREIGN KEY (CampaignID) REFERENCES campaigns (CampaignID) ON DELETE SET NULL');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
