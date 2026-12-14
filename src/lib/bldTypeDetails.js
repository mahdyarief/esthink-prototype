esp.define("lib/bldTypeDetails.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.DOC_STATUS = exports.DOC_KINDS = exports.DETAIL_FIELDS = void 0;
// Detail aset per jenis dan field umum, dari Daftar Kategori & Jenis Aset Building (sheet "Input Registry Aset").
// Setiap entri: [key, label, satuan, kewajiban, pilihan?]. Satuan kosong = teks. Pilihan ada = dropdown.
// Kewajiban: Wajib | Bersyarat | Opsional. Yang "Bersyarat" ditandai sebagai bersyarat di form.
const F = (key, label, unit = '', req = 'Bersyarat', options = null) => ({
  key,
  label,
  unit,
  req,
  options
});
const CONN = kind => ({
  kind
});
const DETAIL_FIELDS = exports.DETAIL_FIELDS = {
  'Air Handling Unit (AHU)': [F('designAirflow', 'Design airflow', 'm³/h', 'Wajib')],
  'HVAC Pump': [F('designFlow', 'Design flow', 'm³/h'), F('designHead', 'Design head', 'm', 'Opsional')],
  'Chiller': [F('ratedCooling', 'Rated cooling capacity', 'kW thermal')],
  'Fan Coil Unit (FCU)': [F('ratedCooling', 'Rated cooling capacity', 'kW thermal')],
  'Cooling Tower': [F('heatRejection', 'Design heat rejection', 'kW thermal'), F('designWaterFlow', 'Design water flow', 'm³/h')],
  'AC Split': [F('ratedCooling', 'Rated cooling capacity', 'kW thermal')],
  'VRF/VRV System / Outdoor Unit': [F('ratedCooling', 'Rated cooling capacity', 'kW thermal')],
  'Exhaust Fan': [F('designAirflow', 'Design airflow', 'm³/h')],
  'VAV Terminal Unit': [F('minAirflow', 'Minimum design airflow', 'm³/h'), F('maxAirflow', 'Maximum design airflow', 'm³/h')],
  'Lighting Group / Circuit': [F('circuitCode', 'Kode circuit', ''), F('fixtureCount', 'Jumlah armatur lampu', 'unit'), F('lightingPower', 'Total rated lighting power', 'W')],
  'Emergency Lighting Unit / System': [F('eclSubtype', 'Emergency lighting subtype', '', 'Bersyarat', ['Individual unit', 'Central system']), F('autonomy', 'Rated autonomy', 'min'), F('eclPower', 'Jenis catu daya emergency lighting', '', 'Bersyarat', ['Self-contained battery', 'Central battery'])],
  'Lighting Fixture — LED Panel': [F('ratedPower', 'Rated power', 'W')],
  'Passenger Elevator / Lift': [F('ratedCapacity', 'Rated passenger capacity', 'orang'), F('ratedLoad', 'Rated load', 'kg')],
  'Service / Goods Elevator': [F('ratedLoad', 'Rated load', 'kg')],
  'Escalator': [F('landingFrom', 'Landing asal', ''), F('landingTo', 'Landing tujuan', '')],
  'Moving Walkway': [F('areaFrom', 'Area asal', ''), F('areaTo', 'Area tujuan', '')],
  'Fire Pump': [F('driveType', 'Jenis penggerak', '', 'Bersyarat', ['Electric', 'Diesel']), F('pumpRole', 'Peran pompa', '', 'Bersyarat', ['Duty', 'Standby']), F('ratedFlow', 'Rated flow', 'm³/h'), F('ratedHead', 'Rated head', 'm')],
  'Jockey Pump': [F('ratedFlow', 'Rated flow', 'm³/h'), F('ratedHead', 'Rated head', 'm')],
  'Hydrant': [F('hydrantSubtype', 'Hydrant subtype', '', 'Bersyarat', ['Hydrant', 'Hose reel'])],
  'APAR': [F('medium', 'Extinguishing medium', '', 'Bersyarat', ['Dry powder', 'CO₂', 'Water', 'Foam', 'Wet chemical']), F('agentMass', 'Rated agent mass', 'kg'), F('agentVolume', 'Rated agent volume', 'L')],
  'Door Reader': [F('readerSide', 'Reader side', '', 'Bersyarat', ['Entry', 'Exit'])],
  'Turnstile / Gate': [F('gateSubtype', 'Turnstile/gate subtype', '', 'Bersyarat', ['Turnstile / pedestrian gate', 'Pedestrian gate']), F('zoneIn', 'Zona masuk', ''), F('zoneOut', 'Zona keluar', '')],
  'Vehicle Gate / Parking Barrier': [F('entranceCode', 'Kode entrance', ''), F('entranceName', 'Nama entrance', '')],
  'Electrical Distribution Panel': [F('panelSubtype', 'Panel subtype', '', 'Bersyarat', ['MDP', 'SDP', 'Lighting panel']), F('ratedVoltage', 'Rated voltage', 'V'), F('ratedCurrent', 'Rated current', 'A'), F('phases', 'Jumlah phase', 'phase', 'Bersyarat', ['1', '3'])],
  'Genset': [F('gensetRole', 'Peran genset', '', 'Bersyarat', ['Standby', 'Prime', 'Continuous']), F('fuel', 'Jenis bahan bakar', '', 'Bersyarat', ['Diesel', 'Gas', 'Bensin', 'Dual-fuel', 'Lainnya']), F('ratedActive', 'Rated active power', 'kW'), F('ratedApparent', 'Rated apparent power', 'kVA'), F('pf', 'Rated power factor', 'rasio 0–1')],
  'UPS': [F('ratedActive', 'Rated active power', 'kW'), F('ratedApparent', 'Rated apparent power', 'kVA')],
  'Trafo': [F('trafoRole', 'Transformer role', '', 'Bersyarat', ['Distribution', 'Isolation', 'Lainnya']), F('ratedApparent', 'Rated apparent power', 'kVA'), F('primaryVoltage', 'Primary rated voltage', 'V'), F('secondaryVoltage', 'Secondary rated voltage', 'V')],
  'Automatic Transfer Switch (ATS)': [F('ratedCurrent', 'Rated current', 'A'), F('ratedVoltage', 'Rated voltage', 'V')],
  'Pompa Air': [F('pumpRole', 'Pump role', '', 'Bersyarat', ['Transfer', 'Booster', 'Circulation', 'Drainage']), F('ratedFlow', 'Rated flow', 'm³/h'), F('ratedHead', 'Rated head', 'm')],
  'Tangki Air': [F('tankFunction', 'Fungsi tangki', '', 'Bersyarat', ['Potable water', 'Raw water', 'Reuse water', 'Wastewater']), F('tankCapacity', 'Tank capacity', 'm³')],
  'Water Leak Sensor / Sensor Kebocoran Air': [F('leakSubtype', 'Leak sensor subtype', '', 'Bersyarat', ['Point', 'Sensing cable'])],
  'STP / IPAL': [F('wasteType', 'Jenis air limbah', '', 'Bersyarat', ['Domestik', 'Industri', 'Campuran']), F('treatmentCap', 'Design treatment capacity', 'm³/day')],
  'NVR / VMS': [F('nvrSubtype', 'Subtype NVR/VMS', '', 'Bersyarat', ['NVR appliance', 'VMS software'])],
  'Sensor IAQ': [F('tempOffset', 'Offset suhu', '°C', 'Opsional'), F('rhOffset', 'Offset kelembapan', 'percentage point RH', 'Opsional'), F('co2Offset', 'Offset CO₂', 'ppm', 'Opsional'), F('pm25Offset', 'Offset PM2.5', 'µg/m³', 'Opsional')],
  'Temp & RH Sensor': [F('tempOffset', 'Offset suhu', '°C', 'Opsional'), F('rhOffset', 'Offset kelembapan', 'percentage point RH', 'Opsional')],
  'CO Sensor': [F('coOffset', 'Offset CO', 'ppm', 'Opsional')],
  'CO2 Sensor': [F('co2Offset', 'Offset CO₂', 'ppm', 'Opsional')]
};
// Field umum untuk semua jenis aset (di luar yang sudah ada di form).
const DOC_STATUS = exports.DOC_STATUS = ['Available', 'Missing', 'N/A'];
const DOC_KINDS = exports.DOC_KINDS = [['manual', 'Status dokumen manual'], ['garansi', 'Status dokumen garansi'], ['asbuilt', 'Status dokumen as-built']];
});
