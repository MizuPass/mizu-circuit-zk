/* eslint-disable no-console */
const path = require("path");
const circom_tester = require("circom_tester");

// circomlibjs is ESM; use dynamic import
async function loadPoseidon() {
  const { buildPoseidon } = await import("circomlibjs");
  return buildPoseidon();
}

function feToBigInt(F, x) {
  return (typeof x === "bigint") ? x : F.toObject(x);
}

function toDecStr(F, x) {
  return feToBigInt(F, x).toString();
}

/** Poseidon(2) parent hash -> BigInt */
function merkleUp(F, poseidon, leftBI, rightBI) {
  return feToBigInt(F, poseidon([leftBI, rightBI]));
}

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

function getConstraintCount(circuit) {
  if (circuit?.r1cs?.nConstraints != null) return circuit.r1cs.nConstraints;
  if (Array.isArray(circuit?.constraints)) return circuit.constraints.length;
  return null;
}

async function main() {
  console.log("🧪 Testing Ticket Verification Circuit (direct-test)...");

  const poseidon = await loadPoseidon();
  const F = poseidon.F;

  const circuitPath  = path.join(__dirname, "../circuits/ticket-verification.circom");
  const includePath  = path.join(__dirname, "../node_modules/circomlib/circuits");
  const circuit = await circom_tester.wasm(circuitPath, {
    include: [includePath],
    recompile: true,
  });

  console.log("✅ Circuit compiled");
  const n = getConstraintCount(circuit);
  if (n != null) console.log(`📊 Constraints: ${n}`);

  const merkleDepth = 10;

  const eventId          = 12345678901234567890n;
  const uniqueIdentifier = 11525524945635186591472130886534163131251490733112599213616452520776995443940n;
  const ticketId         = 567890123456789012345678901234567890n;
  const ticketSecret     = 999999999999999999999999999999999999999999n;

  const ticketTimestamp  = 1726156800n;
  const currentTimestamp = 1726243200n;

  const leafBI          = feToBigInt(F, poseidon([ticketId, uniqueIdentifier, ticketSecret]));
  const nullifierHashBI = feToBigInt(F, poseidon([ticketId, uniqueIdentifier]));

  const pathIdx = Array.from({ length: merkleDepth }, (_, i) => (i % 2));
  const zero = 0n;
  const pathElemsBI = Array(merkleDepth).fill(zero);

  const rootBI = buildPathAndRoot(F, poseidon, leafBI, pathElemsBI, pathIdx);

  const validInputs = {
    eventId:           eventId.toString(),
    nullifierHash:     toDecStr(F, nullifierHashBI),
    merkleRoot:        toDecStr(F, rootBI),
    currentTimestamp:  currentTimestamp.toString(),

    uniqueIdentifier:  uniqueIdentifier.toString(),
    ticketId:          ticketId.toString(),
    ticketSecret:      ticketSecret.toString(),
    ticketTimestamp:   ticketTimestamp.toString(),

    merklePathElements: pathElemsBI.map((x) => toDecStr(F, x)),
    merklePathIndices:  pathIdx,
  };

  // ---------- Valid ----------
  const wValid = await circuit.calculateWitness(validInputs, true);
  await circuit.checkConstraints(wValid);
  console.log(`✅ Valid case passed, output valid=${wValid[1]}`);

  // ---------- Invalid nullifier ----------
  const invalidNullifierInputs = { ...validInputs, nullifierHash: "1" };
  try {
    await circuit.calculateWitness(invalidNullifierInputs, true);
    console.error("❌ Unexpected: invalid nullifier did not fail");
  } catch {
    console.log("🛡️  Correctly rejected: invalid nullifier");
  }

  // ---------- Invalid merkle path ----------
  const badPathElems = [...validInputs.merklePathElements];
  badPathElems[0] = "123";
  const invalidMerkleInputs = { ...validInputs, merklePathElements: badPathElems };
  try {
    await circuit.calculateWitness(invalidMerkleInputs, true);
    console.error("❌ Unexpected: invalid merkle path did not fail");
  } catch {
    console.log("🛡️  Correctly rejected: invalid merkle path");
  }

  // ---------- Out-of-window timestamp ----------
  const tooLateInputs = {
    ...validInputs,
    currentTimestamp: (BigInt(validInputs.ticketTimestamp) + 2592000n + 1n).toString(),
  };
  try {
    await circuit.calculateWitness(tooLateInputs, true);
    console.error("❌ Unexpected: expired window did not fail");
  } catch {
    console.log("🛡️  Correctly rejected: expired ticket window");
  }

  console.log("🎉 direct-test completed");
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
