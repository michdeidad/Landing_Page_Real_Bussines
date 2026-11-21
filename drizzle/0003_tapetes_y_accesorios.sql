-- Conserva los registros existentes: la categoría "piso_accesorios" pasa a llamarse "tapetes".
UPDATE `catalog_items` SET `category` = 'tapetes' WHERE `category` = 'piso_accesorios';
--> statement-breakpoint
ALTER TABLE `catalog_items` MODIFY COLUMN `category` enum('asientos','volantes','puertas','techo','tapetes','accesorios') NOT NULL;
