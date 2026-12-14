
/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `attribute` (
  `AttributeID` int NOT NULL AUTO_INCREMENT,
  `AttributeName` varchar(255) DEFAULT NULL,
  `SpecializationsFlag` tinyint DEFAULT NULL,
  PRIMARY KEY (`AttributeID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `attributescale` (
  `AttributeScaleID` int NOT NULL AUTO_INCREMENT,
  `AttributeID` int NOT NULL,
  `ScaleType` set('MINOR','MODERATE','MAJOR') NOT NULL,
  `AttributeCost` int NOT NULL,
  `AttributeFormula` varchar(255) DEFAULT NULL,
  `PowerSlots` int DEFAULT NULL,
  PRIMARY KEY (`AttributeScaleID`),
  KEY `AttributeID` (`AttributeID`),
  CONSTRAINT `attributescale_ibfk_1` FOREIGN KEY (`AttributeID`) REFERENCES `attribute` (`AttributeID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `attributespecialization` (
  `AttributeSpecializationID` int NOT NULL AUTO_INCREMENT,
  `AttributeScaleID` int NOT NULL,
  `SpecializationName` varchar(255) NOT NULL,
  `AttributeCost` int DEFAULT NULL,
  `AttributeFormula` int DEFAULT NULL,
  `PowerSlots` int DEFAULT NULL,
  PRIMARY KEY (`AttributeSpecializationID`),
  KEY `AttributeScaleID` (`AttributeScaleID`),
  CONSTRAINT `attributespecialization_ibfk_1` FOREIGN KEY (`AttributeScaleID`) REFERENCES `attributescale` (`AttributeScaleID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `campaign_gear` (
  `GearID` char(36) NOT NULL,
  `CampaignID` char(36) NOT NULL,
  `ItemID` varchar(50) NOT NULL,
  `SourceItemID` varchar(50) DEFAULT NULL,
  `SubmittedByUserID` int DEFAULT NULL,
  `Status` varchar(12) NOT NULL DEFAULT 'pending',
  `ReviewNote` varchar(500) DEFAULT NULL,
  `SubmittedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ReviewedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`GearID`),
  UNIQUE KEY `uq_campaign_gear_item` (`ItemID`),
  KEY `ix_campaign_gear_campaign` (`CampaignID`,`Status`),
  KEY `ix_campaign_gear_source` (`CampaignID`,`SourceItemID`),
  KEY `fk_campaign_gear_submitter` (`SubmittedByUserID`),
  CONSTRAINT `fk_campaign_gear_campaign` FOREIGN KEY (`CampaignID`) REFERENCES `campaigns` (`CampaignID`) ON DELETE CASCADE,
  CONSTRAINT `fk_campaign_gear_item` FOREIGN KEY (`ItemID`) REFERENCES `item` (`ItemID`) ON DELETE CASCADE,
  CONSTRAINT `fk_campaign_gear_submitter` FOREIGN KEY (`SubmittedByUserID`) REFERENCES `users` (`UserID`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `campaign_invites` (
  `InviteID` char(36) NOT NULL,
  `CampaignID` char(36) NOT NULL,
  `Email` varchar(254) NOT NULL,
  `TokenHash` char(64) NOT NULL,
  `InvitedByUserID` int NOT NULL,
  `Status` varchar(10) NOT NULL DEFAULT 'pending',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ExpiresAt` datetime NOT NULL,
  `RespondedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`InviteID`),
  UNIQUE KEY `uq_campaign_invites_token` (`TokenHash`),
  KEY `ix_campaign_invites_email` (`Email`,`Status`),
  KEY `ix_campaign_invites_campaign` (`CampaignID`,`Status`),
  KEY `ix_campaign_invites_inviter` (`InvitedByUserID`,`CreatedAt`),
  CONSTRAINT `fk_campaign_invites_campaign` FOREIGN KEY (`CampaignID`) REFERENCES `campaigns` (`CampaignID`) ON DELETE CASCADE,
  CONSTRAINT `fk_campaign_invites_inviter` FOREIGN KEY (`InvitedByUserID`) REFERENCES `users` (`UserID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `campaign_members` (
  `CampaignID` char(36) NOT NULL,
  `UserID` int NOT NULL,
  `JoinedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`CampaignID`,`UserID`),
  KEY `ix_campaign_members_user` (`UserID`),
  CONSTRAINT `fk_campaign_members_campaign` FOREIGN KEY (`CampaignID`) REFERENCES `campaigns` (`CampaignID`) ON DELETE CASCADE,
  CONSTRAINT `fk_campaign_members_user` FOREIGN KEY (`UserID`) REFERENCES `users` (`UserID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `campaigns` (
  `CampaignID` char(36) NOT NULL,
  `Name` varchar(120) NOT NULL,
  `Description` text,
  `GMUserID` int NOT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`CampaignID`),
  KEY `ix_campaigns_gm` (`GMUserID`),
  CONSTRAINT `fk_campaigns_gm` FOREIGN KEY (`GMUserID`) REFERENCES `users` (`UserID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `characters` (
  `CharacterID` char(36) NOT NULL,
  `OwnerUserID` int NOT NULL,
  `CampaignID` char(36) DEFAULT NULL,
  `Name` varchar(120) NOT NULL,
  `Data` mediumtext NOT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`CharacterID`),
  KEY `ix_characters_owner` (`OwnerUserID`),
  KEY `ix_characters_campaign` (`CampaignID`),
  CONSTRAINT `fk_characters_campaign` FOREIGN KEY (`CampaignID`) REFERENCES `campaigns` (`CampaignID`) ON DELETE SET NULL,
  CONSTRAINT `fk_characters_owner` FOREIGN KEY (`OwnerUserID`) REFERENCES `users` (`UserID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `errata` (
  `ErrataID` int NOT NULL,
  `Section` varchar(32) NOT NULL,
  `PageStart` smallint NOT NULL,
  `PageEnd` smallint DEFAULT NULL,
  `Subject` varchar(128) NOT NULL,
  `ErrataType` varchar(16) NOT NULL,
  `ErrataText` text NOT NULL,
  `AddedOn` date DEFAULT NULL,
  PRIMARY KEY (`ErrataID`),
  KEY `ix_errata_page` (`PageStart`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `errata_change` (
  `ErrataChangeID` int NOT NULL,
  `ErrataID` int NOT NULL,
  `ItemName` varchar(128) DEFAULT NULL,
  `FieldName` varchar(96) NOT NULL,
  `OldValue` varchar(255) DEFAULT NULL,
  `NewValue` varchar(255) NOT NULL,
  PRIMARY KEY (`ErrataChangeID`),
  KEY `ix_errata_change_item` (`ItemName`),
  KEY `fk_errata_change_errata` (`ErrataID`),
  CONSTRAINT `fk_errata_change_errata` FOREIGN KEY (`ErrataID`) REFERENCES `errata` (`ErrataID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `item` (
  `ItemID` varchar(50) NOT NULL,
  `ItemName` varchar(200) DEFAULT NULL,
  `Category` varchar(100) DEFAULT NULL,
  `Source` varchar(40) DEFAULT NULL,
  `GroupSize` smallint DEFAULT NULL,
  `Description` text,
  `ItemSize` int DEFAULT NULL,
  `ItemTypeID` int DEFAULT NULL,
  `CostRating` int DEFAULT NULL,
  `IsPublic` tinyint DEFAULT '0',
  `OwnerUserID` int DEFAULT NULL,
  PRIMARY KEY (`ItemID`),
  KEY `item_itemtype_fk` (`ItemTypeID`),
  KEY `ix_item_owner` (`OwnerUserID`),
  CONSTRAINT `item_itemtype_fk` FOREIGN KEY (`ItemTypeID`) REFERENCES `itemtype` (`ItemTypeID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `itemattribute` (
  `ItemAttributeID` int NOT NULL,
  `ItemID` varchar(50) NOT NULL,
  `ParentAttributeID` int DEFAULT NULL,
  `AttributeID` int DEFAULT NULL,
  `AttributeScaleID` int DEFAULT NULL,
  `Rank` int DEFAULT NULL,
  `Implementation` varchar(50) DEFAULT NULL,
  `BuildPoints` int DEFAULT NULL,
  `PowerSlots` int DEFAULT NULL,
  `System` varchar(200) DEFAULT NULL,
  `SortOrder` int DEFAULT NULL,
  PRIMARY KEY (`ItemAttributeID`,`ItemID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `itemlimit` (
  `LimitID` int NOT NULL,
  `ItemID` varchar(50) NOT NULL,
  `LimitDesc` varchar(200) DEFAULT NULL,
  `LimitScale` int DEFAULT NULL,
  `BuildPoints` int DEFAULT NULL,
  `itemlimitcol` varchar(45) DEFAULT NULL,
  PRIMARY KEY (`LimitID`,`ItemID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `itemmodifier` (
  `ModifierID` int NOT NULL,
  `ItemID` varchar(50) NOT NULL,
  `ModifierName` varchar(100) DEFAULT NULL,
  `SkillID` int DEFAULT NULL,
  PRIMARY KEY (`ModifierID`,`ItemID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `itemsize` (
  `ItemSizeID` int NOT NULL AUTO_INCREMENT,
  `SizeName` varchar(255) NOT NULL,
  `BasePoints` int DEFAULT NULL,
  `IncrementPoints` int DEFAULT NULL,
  `BaseCR` int DEFAULT NULL,
  `BaseBody` int DEFAULT NULL,
  PRIMARY KEY (`ItemSizeID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `itemtag` (
  `TagID` int NOT NULL,
  `ItemID` varchar(50) NOT NULL,
  `TagDesc` varchar(200) DEFAULT NULL,
  `TagRank` int DEFAULT NULL,
  `TagFree` bit(1) DEFAULT NULL,
  `BuildPoints` int DEFAULT NULL,
  PRIMARY KEY (`TagID`,`ItemID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `itemtask` (
  `TaskID` int NOT NULL,
  `ItemID` varchar(50) NOT NULL,
  `TaskName` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`TaskID`,`ItemID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `itemtype` (
  `ItemTypeID` int NOT NULL AUTO_INCREMENT,
  `ItemTypeName` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`ItemTypeID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `limitationtype` (
  `LimitationTypeID` int NOT NULL AUTO_INCREMENT,
  `LimitationName` set('MINOR','MODERATE','MAJOR') NOT NULL,
  `LimitationCost` int NOT NULL,
  PRIMARY KEY (`LimitationTypeID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `login_attempts` (
  `AttemptID` int NOT NULL AUTO_INCREMENT,
  `Email` varchar(254) NOT NULL,
  `Ip` varchar(45) NOT NULL,
  `AttemptedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`AttemptID`),
  KEY `ix_login_attempts_email` (`Email`,`AttemptedAt`),
  KEY `ix_login_attempts_ip` (`Ip`,`AttemptedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `skills` (
  `skillID` int NOT NULL AUTO_INCREMENT,
  `skillName` varchar(100) NOT NULL,
  `SkillType` varchar(10) NOT NULL DEFAULT 'Skill',
  PRIMARY KEY (`skillID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_identities` (
  `Provider` varchar(20) NOT NULL,
  `Subject` varchar(255) NOT NULL,
  `UserID` int NOT NULL,
  `Email` varchar(254) NOT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Provider`,`Subject`),
  KEY `ix_user_identities_user` (`UserID`),
  CONSTRAINT `fk_user_identities_user` FOREIGN KEY (`UserID`) REFERENCES `users` (`UserID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_tokens` (
  `TokenHash` char(64) NOT NULL,
  `UserID` int NOT NULL,
  `Purpose` varchar(20) NOT NULL,
  `ExpiresAt` datetime NOT NULL,
  `UsedAt` datetime DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`TokenHash`),
  KEY `ix_user_tokens_user` (`UserID`,`Purpose`),
  CONSTRAINT `fk_user_tokens_user` FOREIGN KEY (`UserID`) REFERENCES `users` (`UserID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `UserID` int NOT NULL AUTO_INCREMENT,
  `Email` varchar(254) NOT NULL,
  `DisplayName` varchar(100) NOT NULL,
  `PasswordHash` varchar(255) DEFAULT NULL,
  `Role` varchar(20) NOT NULL DEFAULT 'player',
  `EmailVerifiedAt` datetime DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `LastLoginAt` datetime DEFAULT NULL,
  PRIMARY KEY (`UserID`),
  UNIQUE KEY `uq_users_email` (`Email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

