CREATE TABLE `catalog_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`imageUrl` text NOT NULL,
	`category` enum('asientos','volantes','puertas','techo','piso_accesorios') NOT NULL,
	`style` enum('deportivo_racing','ejecutivo_elegante','personalizado_custom') NOT NULL,
	`materials` varchar(255),
	`tags` varchar(255),
	`featured` int NOT NULL DEFAULT 0,
	`whatsappMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `catalog_items_id` PRIMARY KEY(`id`)
);
