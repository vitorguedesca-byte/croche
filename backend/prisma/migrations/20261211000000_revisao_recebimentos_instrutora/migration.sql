CREATE TABLE `RevisaoRecebimentoInstrutora` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `instrutoraId` INTEGER NOT NULL,
    `instrutora` VARCHAR(120) NOT NULL,
    `competencia` CHAR(7) NOT NULL,
    `pedido` VARCHAR(500) NOT NULL,
    `resposta` VARCHAR(500) NULL,
    `chaveAberta` VARCHAR(30) NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `concluidaEm` DATETIME(3) NULL,

    UNIQUE INDEX `RevisaoRecebimentoInstrutora_chaveAberta_key` (`chaveAberta`),
    INDEX `RevisaoRecebimentoInstrutora_instrutoraId_competencia_idx` (`instrutoraId`, `competencia`),
    INDEX `RevisaoRecebimentoInstrutora_competencia_concluidaEm_idx` (`competencia`, `concluidaEm`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
