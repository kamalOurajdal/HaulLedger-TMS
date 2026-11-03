/*
  Warnings:

  - A unique constraint covering the columns `[perDiemId]` on the table `SettlementLineItem` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "SettlementLineItem_perDiemId_key" ON "SettlementLineItem"("perDiemId");
