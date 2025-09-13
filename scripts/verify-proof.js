/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { groth16 } = require("snarkjs");

async function main() {
  console.log("🧾 Verifying proof...");

  const vkeyPath  = path.join(__dirname, "../build/verification_key.json");
  const proofPath = path.join(__dirname, "../build/proof.json");
  const pubPath   = path.join(__dirname, "../build/public.json");

  if (!fs.existsSync(vkeyPath)) throw new Error("Missing verification key. Run `npm run build`.");
  if (!fs.existsSync(proofPath) || !fs.existsSync(pubPath)) {
    throw new Error("Missing proof/public signals. Run `npm run prove` first.");
  }

  const vkey  = JSON.parse(fs.readFileSync(vkeyPath, "utf8"));
  const proof = JSON.parse(fs.readFileSync(proofPath, "utf8"));
  const pub   = JSON.parse(fs.readFileSync(pubPath, "utf8"));

  const ok = await groth16.verify(vkey, pub, proof);
  if (!ok) throw new Error("Verification failed ❌");
  console.log("✅ Verification OK");
  process.exit(0);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
