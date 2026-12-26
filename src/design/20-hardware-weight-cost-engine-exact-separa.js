/* ----- 12. HARDWARE, WEIGHT & COST ENGINE (EXACT SEPARATION!) ----- */
function computeHardwareAndCost(s, ptGeo, parts, nesting) {
  const matUsage = {};
  let totalStitchArea = 0, totalCutArea = 0, totalSeamArea = 0, totalNestWaste = 0, totalReserveArea = 0;
  let fabricWeightCutG = 0, fabricWeightBoughtG = 0, fabricCostRp = 0;
  let incompleteCost = false;
  const isUnfilled = v => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));

  for (const role of Object.keys(FABRIC_ROLES)) {
    const roleParts = parts.filter(p => p.mat === role);
    if (!roleParts.length) continue;
    const nest = nesting[role];
    const stitchA = roleParts.reduce((t, p) => t + (p.stitchArea || 0) * (p.qty || 1), 0);
    const cutA = roleParts.reduce((t, p) => t + (p.cutArea || 0) * (p.qty || 1), 0);
    const seamA = Math.max(0, cutA - stitchA);
    const nestArea = nest ? nest.rollAreaM2 : 0;
    const nestWaste = nest ? nest.wasteAreaM2 : 0;
    const rawM = nest ? nest.height / 100 : 0;
    const reserveM = rawM * (s.waste / 100);
    const buyM = (nest && nest.verifyOk && nest.unplaced === 0) ? Math.ceil((rawM + reserveM) * 100) / 100 : 0;
    const buyArea = buyM * ((s[role + 'Width'] || 150) / 100);
    const reserveArea = Math.max(0, buyArea - nestArea);
    const gsm = s[role + 'G'] || 0;
    const wCut = cutA * gsm;
    const wBought = buyArea * gsm;
    const price = s[role + 'Price'];
    let cost = 0;
    if (!nest?.verifyOk || nest.unplaced || isUnfilled(price)) incompleteCost = true;
    else cost = buyM * price;

    matUsage[role] = {
      role, label: FABRIC_ROLES[role], fabricName: FABRICS[s[role + 'Type']]?.[0] || 'Kustom',
      gsm, width: s[role + 'Width'], stretch: s[role + 'Stretch'],
      stitchA, cutA, seamA, nestArea, nestWaste, reserveArea,
      rawM, buyM, buyYd: buyM / YARD, buyArea,
      efficiencyPct: nest ? nest.efficiencyPct : 0,
      weightCutG: wCut, weightBoughtG: wBought,
      price: isUnfilled(price) ? null : price,
      cost, unplaced: nest ? nest.unplaced : 0, verifyOk: nest ? nest.verifyOk : true
    };
    totalStitchArea += stitchA;
    totalCutArea += cutA;
    totalSeamArea += seamA;
    totalNestWaste += nestWaste;
    totalReserveArea += reserveArea;
    fabricWeightCutG += wCut;
    fabricWeightBoughtG += wBought;
    fabricCostRp += cost;
  }

  // Exact accessory calculations from real geometry
  const guyCount = s.model === 'pt' ? ptGeo.guys.length : (s.model === 'p' ? 8 : (s.model === 't' ? 8 : 6));
  const guyTotalM = s.model === 'pt'
    ? ptGeo.guys.reduce((t, g) => t + g.len, 0) / 100
    : (guyCount * (s.run + s.tail)) / 100;
  const poleCount = s.model === 'pt' ? 2 : (s.model === 'p' ? 1 : 2);
  const pegCount = s.model === 'pt' ? 8 : (s.model === 'p' ? 8 : 6);
  const zipPaths = s.model === 'pt' ? ptGeo.zips
    : s.model === 't' ? []
    : [{ id: 'Z1', name: 'Ritsleting pintu', len: s.model === 'a' ? hyp(s.H - s.G, s.V) : hyp(s.H - s.G, s.L / 2) }];
  const zipTotalM = zipPaths.reduce((t, z) => t + z.len, 0) / 100;
  const sliderCount = zipPaths.length * 2;
  const loopCount = s.model === 'pt' ? 8 : (s.model === 'p' ? 8 : 6);
  const buckleCount = s.model === 'pt' ? 2 : 2;
  const hookCount = s.net ? 4 : 0;
  const shockM = s.net ? 1.4 : 0;
  const seamTapeM = parts.reduce((t, p) => t + (p.edges || []).filter(e => e.func === 'seam' || e.isSplit).reduce((a, e) => a + e.stitch2D, 0), 0) / 200;

  const accItems = [
    ['Pasak tenda', pegCount, 'bh', s.pegG, s.pegRp],
    ['Tali guyline', round2(guyTotalM), 'm', s.lineG, s.lineRp],
    ['Loop tie-out & lineloc', loopCount, 'bh', s.loopG, s.loopRp],
    ['Webbing & buckle', buckleCount, 'set', s.buckleG, s.buckleRp],
    ['Hook inner & pengait', hookCount, 'bh', s.hookG, s.hookRp],
    ['Shock cord / elastis', shockM, 'm', s.shockG, s.shockRp],
    ['Ritsleting (panjang riil)', round2(zipTotalM), 'm', s.zipG, s.zipRp],
    ['Slider ritsleting', sliderCount, 'bh', s.sliderG, s.sliderRp],
    ['Seam tape / sealant', round2(seamTapeM), 'm', s.tapeG / 10, s.tapeRp / 10],
    ['Kantong / stuff sack', 1, 'bh', s.sackG, s.sackRp],
    ['Benang & ekstra', 1, 'paket', s.extraG, s.extraRp]
  ];
  let accWeightTotal = 0, accCostRp = 0;
  const accRows = accItems.map(([name, qty, unit, unitG, unitRp]) => {
    const wG = qty * (Number(unitG) || 0);
    let cost = 0;
    if (isUnfilled(unitRp)) incompleteCost = true;
    else cost = qty * unitRp;
    accWeightTotal += wG;
    accCostRp += cost;
    return { name, qty, unit, unitG, wG, unitRp: isUnfilled(unitRp) ? null : unitRp, cost };
  });

  const poleWeightTotal = poleCount * (Number(s.poleG) || 0);
  const poleCostRp = isUnfilled(s.poleRp) ? (s.includePole ? (incompleteCost = true, 0) : 0) : (s.includePole ? s.poleRp : 0);

  // Separated weight totals (NO double counting!)
  const weightNoPole = fabricWeightCutG + accWeightTotal;
  const weightWithPole = weightNoPole + poleWeightTotal;
  const weightBoughtWithAcc = fabricWeightBoughtG + accWeightTotal;

  // Separated COGS & pricing (guard division by zero!)
  const cutSew = isUnfilled(s.cutSewRp) ? (incompleteCost = true, 0) : s.cutSewRp;
  const pack = isUnfilled(s.packRp) ? (incompleteCost = true, 0) : s.packRp;
  const discount = isUnfilled(s.discountRp) ? 0 : Math.max(0, s.discountRp);
  const cogsRaw = fabricCostRp + accCostRp + poleCostRp + cutSew + pack;
  const cogs = Math.max(0, cogsRaw - discount);
  const marginPct = clamp(Number(s.marginPct) || 0, 0, 95);
  const sellPrice = marginPct < 100 ? cogs / (1 - marginPct / 100) : cogs;
  const markupPct = cogs > 0 ? ((sellPrice - cogs) / cogs) * 100 : 0;

  return {
    matUsage, totalStitchArea, totalCutArea, totalSeamArea, totalNestWaste, totalReserveArea,
    fabricWeightCutG, fabricWeightBoughtG, accWeightTotal, poleWeightTotal,
    weightNoPole, weightWithPole, weightBoughtWithAcc,
    fabricCostRp, accCostRp, poleCostRp, cutSew, pack, discount,
    cogsRaw, cogs, marginPct, sellPrice, markupPct,
    accRows, guyCount, guyTotalM, poleCount, pegCount, zipPaths, zipTotalM, seamTapeM,
    incompleteCost
  };
}

