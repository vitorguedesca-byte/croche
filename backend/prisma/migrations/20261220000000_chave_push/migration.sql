-- CreateTable
CREATE TABLE `ChavePush` (
    `id` INTEGER NOT NULL,
    `publicKey` VARCHAR(90) NOT NULL,
    `privateKey` VARCHAR(60) NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
