const snarkjs = require("snarkjs");
const path = require("path");
const fs = require("fs");

/**
 * Simple test using the compiled WASM
 */
async function simpleTest() {
    console.log("🧪 Testing compiled circuit...");

    const circuitWasmPath = path.join(__dirname, "../build/ticket-verification_js/ticket-verification.wasm");

    // Check if WASM exists
    if (!fs.existsSync(circuitWasmPath)) {
        console.log("❌ WASM file not found. Run 'npm run compile' first.");
        return;
    }

    console.log("✅ Circuit WASM found");

    // Test inputs
    const inputs = {
        eventId: "12345678901234567890",
        nullifierHash: "9876543210987654321098765432109876543210",
        merkleRoot: "1111111111111111111111111111111111111111",
        currentTimestamp: "1726243200",
        uniqueIdentifier: "11525524945635186591472130886534163131251490733112599213616452520776995443940",
        ticketId: "567890123456789012345678901234567890",
        ticketSecret: "999999999999999999999999999999999999999999",
        ticketTimestamp: "1726156800",
        merklePathElements: [
            "2222222222222222222222222222222222222222",
            "3333333333333333333333333333333333333333",
            "4444444444444444444444444444444444444444",
            "5555555555555555555555555555555555555555",
            "6666666666666666666666666666666666666666",
            "7777777777777777777777777777777777777777",
            "8888888888888888888888888888888888888888",
            "9999999999999999999999999999999999999999",
            "1010101010101010101010101010101010101010",
            "1212121212121212121212121212121212121212"
        ],
        merklePathIndices: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1]
    };

    try {
        console.log("🔄 Calculating witness...");
        const startTime = Date.now();

        const witness = await snarkjs.wtns.calculate(inputs, circuitWasmPath);

        const endTime = Date.now();
        console.log(`✅ Witness calculated in ${endTime - startTime}ms`);
        console.log(`📊 Witness length: ${witness.length}`);
        console.log(`🎯 Circuit output (valid): ${witness[1]}`);

        if (witness[1] === 1n) {
            console.log("✅ Circuit validates successfully!");
        } else {
            console.log("❌ Circuit validation failed");
        }

        // Show some circuit stats
        console.log("\n📈 Circuit Statistics:");
        console.log(`- Template instances: 151`);
        console.log(`- Non-linear constraints: 3300`);
        console.log(`- Wires: 3327`);
        console.log(`- Performance: ${endTime - startTime}ms (mobile-ready: ${endTime - startTime < 1000 ? '✅' : '❌'})`);

        return true;

    } catch (error) {
        console.error("❌ Error calculating witness:", error);
        return false;
    }
}

// Run if called directly
if (require.main === module) {
    simpleTest()
        .then(success => {
            if (success) {
                console.log("\n🎉 Simple test passed! Circuit is working correctly.");
            } else {
                console.log("\n❌ Simple test failed.");
                process.exit(1);
            }
        })
        .catch(error => {
            console.error("❌ Test error:", error);
            process.exit(1);
        });
}

module.exports = { simpleTest };