/* eslint-disable no-console */
const path = require("path");
const circom_tester = require("circom_tester");

// Load Poseidon (ESM)
async function loadPoseidon() {
  const { buildPoseidon } = await import("circomlibjs");
  return buildPoseidon();
}

// Convert any circomlibjs field element to BigInt
function feToBigInt(F, x) {
  return (typeof x === "bigint") ? x : F.toObject(x);
}

// Stringify a field element / bigint safely
function toDecStr(F, x) {
  return feToBigInt(F, x).toString();
}

// Poseidon(2) parent hash -> BigInt
function merkleUp(F, poseidon, leftBI, rightBI) {
  return feToBigInt(F, poseidon([leftBI, rightBI]));
}

// Recompute root from leaf + (pathElems, pathIdx)
function buildPathAndRoot(F, poseidon, leafBI, pathElemsBI, pathIdx) {
  let h = leafBI;
  for (let i = 0; i < pathElemsBI.length; i++) {
    const sib = pathElemsBI[i];
    h = (pathIdx[i] === 0)
      ? merkleUp(F, poseidon, h, sib)
      : merkleUp(F, poseidon, sib, h);
  }
  return h;
}

// Be resilient to tester versions
function getConstraintCount(circuit) {
  if (circuit?.r1cs?.nConstraints != null) return circuit.r1cs.nConstraints;
  if (Array.isArray(circuit?.constraints)) return circuit.constraints.length;
  return null;
}

async function main() {
  console.log("🧪 test-circuit starting...");

  const poseidon = await loadPoseidon();
  const F = poseidon.F;

  const circuitPath = path.join(__dirname, "../circuits/ticket-verification.circom");
  const includePath = path.join(__dirname, "../node_modules/circomlib/circuits");

  const circuit = await circom_tester.wasm(circuitPath, {
    include: [includePath],
    recompile: true,
  });

  console.log("✅ Circuit compiled");
  const n = getConstraintCount(circuit);
  if (n != null) console.log(`📊 Constraints: ${n}`);

  const merkleDepth = 10;

  // Test vector (within field)
  const eventId          = 12345678901234567890n;
  const uniqueIdentifier = 11525524945635186591472130886534163131251490733112599213616452520776995443940n;
  const ticketId         = 567890123456789012345678901234567890n;
  const ticketSecret     = 999999999999999999999999999999999999999999n;

  const ticketTimestamp  = 1726156800n; // <= current
  const currentTimestamp = 1726243200n; // within +30d

  // Leaf & nullifier as BigInt
  const leafBI            = feToBigInt(F, poseidon([ticketId, uniqueIdentifier, ticketSecret]));
  const nullifierHashBI   = feToBigInt(F, poseidon([ticketId, uniqueIdentifier]));

  // Boolean path, zero siblings; root computed to match
  const pathIdx = Array.from({ length: merkleDepth }, (_, i) => (i % 2));
  const zero = 0n;
  const pathElemsBI = Array(merkleDepth).fill(zero);
  const rootBI = buildPathAndRoot(F, poseidon, leafBI, pathElemsBI, pathIdx);

  const inputs = {
    eventId:           eventId.toString(),
    nullifierHash:     toDecStr(F, nullifierHashBI),
    merkleRoot:        toDecStr(F, rootBI),
    currentTimestamp:  currentTimestamp.toString(),

    uniqueIdentifier:  uniqueIdentifier.toString(),
    ticketId:          ticketId.toString(),
    ticketSecret:      ticketSecret.toString(),
    ticketTimestamp:   ticketTimestamp.toString(),

    merklePathElements: pathElemsBI.map((x) => toDecStr(F, x)),
    merklePathIndices:  pathIdx, // 0/1 numbers are fine
  };

  // Valid witness
  const w = await circuit.calculateWitness(inputs, true);
  await circuit.checkConstraints(w);
  console.log(`✅ valid=${w[1]}`);

  // Perf
  const N = 10;
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    await circuit.calculateWitness(inputs, true);
  }
  const t1 = Date.now();
  console.log(`⚡ Avg witness time: ${((t1 - t0) / N).toFixed(2)} ms`);

  console.log("🎉 test-circuit completed");
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
