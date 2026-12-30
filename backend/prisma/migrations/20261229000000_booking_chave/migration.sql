-- Chave da reserva pública (29/12/2026): só o hash fica aqui; a chave vai para
-- a tela de quem reservou. Só adição: null nas reservas antigas e nas da escola.
ALTER TABLE `Booking` ADD COLUMN `chaveHash` CHAR(64) NULL;
