CREATE TABLE `complaints` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`address` text NOT NULL,
	`borough` text NOT NULL,
	`category` text NOT NULL,
	`suggested_category` text NOT NULL,
	`confidence` integer NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`duplicate_of` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
