-- AlterTable
ALTER TABLE `AdminUser` ADD COLUMN `valorAulaCentavos` INTEGER NULL;

-- AlterTable
ALTER TABLE `AulaMinistrada` ADD COLUMN `origem` VARCHAR(10) NOT NULL DEFAULT 'admin';

-- CreateTable
CREATE TABLE `AceiteTermos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` INTEGER NOT NULL,
    `versao` VARCHAR(20) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `cpf` VARCHAR(14) NULL,
    `origem` VARCHAR(20) NOT NULL,
    `ip` VARCHAR(64) NULL,
    `navegador` VARCHAR(300) NULL,
    `aceitoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AceiteTermos_versao_idx`(`versao`),
    UNIQUE INDEX `AceiteTermos_clientId_versao_key`(`clientId`, `versao`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FechamentoAutomatico` (
    `competencia` CHAR(7) NOT NULL,
    `instrutoraId` INTEGER NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`competencia`, `instrutoraId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AceiteTermos` ADD CONSTRAINT `AceiteTermos_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

