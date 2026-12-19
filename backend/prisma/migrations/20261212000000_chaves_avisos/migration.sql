-- CreateTable
CREATE TABLE `ChaveAcesso` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `titular` VARCHAR(45) NOT NULL,
    `referencia` CHAR(64) NOT NULL,
    `credencial` TEXT NOT NULL,
    `publica` LONGBLOB NOT NULL,
    `contador` BIGINT NOT NULL,
    `versao` CHAR(64) NOT NULL,
    `criadaEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `usadaEm` DATETIME(3) NULL,

    UNIQUE INDEX `ChaveAcesso_referencia_key`(`referencia`),
    INDEX `ChaveAcesso_titular_idx`(`titular`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AvisoApp` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `titular` VARCHAR(45) NOT NULL,
    `evento` VARCHAR(100) NOT NULL,
    `mensagem` VARCHAR(500) NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lidoEm` DATETIME(3) NULL,

    INDEX `AvisoApp_titular_criadoEm_idx`(`titular`, `criadoEm`),
    UNIQUE INDEX `AvisoApp_titular_evento_key`(`titular`, `evento`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
