import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { FacilitySnapshot } from '../../../packages/shared/src/types';

/**
 * Generates an executive & compliance-grade Shift SCADA Operations & Alarm Audit Log PDF
 * using pdf-lib with facility telemetry, PLC gateway status, ISA-18.2 alarms, and immutable audit log.
 */
export async function generateShiftReportPdf(
  snapshot: FacilitySnapshot,
  requestedBy: { email: string; name: string; role: string }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Shift SCADA Operations & Alarm Audit Log - ${snapshot.facilityCode}`);
  pdfDoc.setAuthor('Open Industrial SCADA Platform');
  pdfDoc.setSubject('ISA-18.2 Shift Operations & Immutable Control Audit Report');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  let page = pdfDoc.addPage([612, 792]);
  let y = 748;

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      page = pdfDoc.addPage([612, 792]);
      y = 748;
    }
  };

  // Header Banner
  page.drawRectangle({
    x: 40,
    y: y - 48,
    width: 532,
    height: 58,
    color: rgb(0.06, 0.08, 0.12),
  });

  page.drawText('OPEN INDUSTRIAL SCADA · SHIFT OPERATIONS & ALARM AUDIT REPORT', {
    x: 54,
    y: y - 14,
    size: 11,
    font: fontBold,
    color: rgb(0.92, 0.95, 0.98),
  });

  page.drawText(
    `Facility: ${snapshot.facilityCode} — ${snapshot.facilityName} | Site: ${snapshot.site}`,
    {
      x: 54,
      y: y - 30,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.7, 0.77, 0.86),
    }
  );

  page.drawText(
    `Generated: ${new Date().toISOString()} | Issued By: ${requestedBy.name} (${requestedBy.role})`,
    {
      x: 54,
      y: y - 42,
      size: 7.5,
      font: fontMono,
      color: rgb(0.58, 0.66, 0.76),
    }
  );

  y -= 72;

  // Section 1: Executive Summary
  const onlinePlcs = snapshot.plcs.filter((p) => p.status === 'ONLINE').length;
  const activeUnack = snapshot.alarms.filter((a) => a.state === 'ACTIVE_UNACK').length;
  const activeAck = snapshot.alarms.filter((a) => a.state === 'ACTIVE_ACK').length;
  const clearedCount = snapshot.alarms.filter((a) => a.state === 'CLEARED').length;

  page.drawText('1. Shift Telemetry & ISA-18.2 Summary', {
    x: 40,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.09, 0.13, 0.18),
  });
  y -= 18;

  const summaryLines = [
    `PLC / Gateway Health:   ${onlinePlcs} / ${snapshot.plcs.length} ONLINE`,
    `Monitored I/O Tags:     ${snapshot.tags.length} Active Tags (${snapshot.tags.filter((t) => t.quality === 'GOOD').length} GOOD Quality)`,
    `ISA-18.2 Alarm States:  ${activeUnack} ACTIVE_UNACK  |  ${activeAck} ACTIVE_ACK  |  ${clearedCount} CLEARED`,
    `Audit Log Entries:      ${snapshot.auditLogs.length} Verified Immutable Operator Actions`,
    `Simulator Mode:         ${snapshot.simulator.activeScenario} (Tick #${snapshot.simulator.tickCount})`,
  ];

  for (const line of summaryLines) {
    page.drawText(line, {
      x: 48,
      y,
      size: 8.5,
      font: fontMono,
      color: rgb(0.18, 0.22, 0.28),
    });
    y -= 13;
  }

  y -= 12;

  // Section 2: PLC / RTU Gateway Registry
  ensureSpace(90);
  page.drawText('2. PLC / RTU Protocol Gateways', {
    x: 40,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.09, 0.13, 0.18),
  });
  y -= 16;

  page.drawText('CODE          PROTOCOL          STATUS    POLL(ms)  ENDPOINT', {
    x: 44,
    y,
    size: 7.5,
    font: fontBold,
    color: rgb(0.35, 0.41, 0.49),
  });
  y -= 12;

  for (const plc of snapshot.plcs) {
    ensureSpace(16);
    const row = `${plc.code.padEnd(13)} ${plc.protocol.padEnd(17)} ${plc.status.padEnd(9)} ${String(plc.pollingIntervalMs).padEnd(9)} ${plc.endpoint.slice(0, 42)}`;
    page.drawText(row, {
      x: 44,
      y,
      size: 7.5,
      font: fontMono,
      color: rgb(0.12, 0.16, 0.22),
    });
    y -= 12;
  }

  y -= 14;

  // Section 3: ISA-18.2 Alarm Log
  ensureSpace(90);
  page.drawText('3. ISA-18.2 Active & Recent Alarm Events', {
    x: 40,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.09, 0.13, 0.18),
  });
  y -= 16;

  page.drawText('STATE         PRIO      TAG          COND    VALUE       MESSAGE', {
    x: 44,
    y,
    size: 7.5,
    font: fontBold,
    color: rgb(0.35, 0.41, 0.49),
  });
  y -= 12;

  for (const alarm of snapshot.alarms.slice(0, 18)) {
    ensureSpace(16);
    const valStr = `${alarm.triggerValue}${alarm.unit}`.padEnd(11);
    const row = `${alarm.state.padEnd(13)} ${alarm.priority.padEnd(9)} ${alarm.tagName.padEnd(12)} ${alarm.condition.padEnd(7)} ${valStr} ${alarm.message.slice(0, 44)}`;
    page.drawText(row, {
      x: 44,
      y,
      size: 7,
      font: fontMono,
      color:
        alarm.state === 'ACTIVE_UNACK'
          ? rgb(0.75, 0.1, 0.1)
          : alarm.state === 'ACTIVE_ACK'
            ? rgb(0.7, 0.4, 0.05)
            : rgb(0.25, 0.3, 0.36),
    });
    y -= 11.5;
  }

  y -= 14;

  // Section 4: Immutable Operator Audit Log
  ensureSpace(90);
  page.drawText('4. Immutable Operator Command & Acknowledgment Audit Log', {
    x: 40,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.09, 0.13, 0.18),
  });
  y -= 16;

  for (const entry of snapshot.auditLogs.slice(0, 20)) {
    ensureSpace(24);
    const ts = entry.timestamp.replace('T', ' ').slice(0, 19);
    page.drawText(
      `[${ts}] ${entry.action} on ${entry.targetId} by ${entry.actorEmail} (${entry.actorRole})`,
      {
        x: 44,
        y,
        size: 7.5,
        font: fontBold,
        color: rgb(0.12, 0.16, 0.22),
      }
    );
    y -= 10.5;
    page.drawText(
      `   Change: ${entry.previousValue} -> ${entry.newValue} | Note: ${entry.reason.slice(0, 68)}`,
      {
        x: 44,
        y,
        size: 7,
        font: fontMono,
        color: rgb(0.32, 0.38, 0.45),
      }
    );
    y -= 13;
  }

  return pdfDoc.save();
}
