-- Recesso em lote por período e unidade (Vitor, 30/11/2026)
--
-- • `unit`: '' = todas as unidades; senão o dia fecha só aquela unidade.
--   A data deixa de ser única sozinha: Ipatinga e Timóteo podem ter linhas
--   próprias no mesmo dia.
-- • `recesso`: a escola decidiu fechar. A aula marcada no recesso vira crédito
--   garantido (feriado oficial continua sem crédito — regra de 02/09/2026).

ALTER TABLE `Holiday`
  ADD COLUMN `unit` VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN `recesso` BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX `Holiday_date_idx` ON `Holiday`(`date`);
DROP INDEX `Holiday_date_key` ON `Holiday`;
CREATE UNIQUE INDEX `Holiday_date_unit_key` ON `Holiday`(`date`, `unit`);
