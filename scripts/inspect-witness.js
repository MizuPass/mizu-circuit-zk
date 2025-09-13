const path = require("path");
const WitnessCalculatorBuilder = require("../build/simple-ticket_js/witness_calculator.js");
const { readFileSync } = require("fs");

/**
 * Inspect the full witness to understand what's happening
 */
async function inspectWitness() {
    console.log("🔍 Inspecting Circuit Witness...");
    console.log("=================================");

    try {
        const wasmPath = path.join(__dirname, "../build/simple-ticket_js/simple-ticket.wasm");
        const wasmBuffer = readFileSync(wasmPath);
        const witnessCalculator = await WitnessCalculatorBuilder(wasmBuffer);

        const inputs = {
            eventId: "1",
            nullifierHash: "999", // Known different value
            expectedOutput: "1",
            uniqueIdentifier: "2",
            ticketId: "3"
        };

        console.log("Input values:");
        console.log(`eventId: ${inputs.eventId}`);
        console.log(`nullifierHash: ${inputs.nullifierHash}`);
        console.log(`uniqueIdentifier: ${inputs.uniqueIdentifier}`);
        console.log(`ticketId: ${inputs.ticketId}`);

        const witness = await witnessCalculator.calculateWitness(inputs, true);

        console.log("\nFull witness values:");
        for (let i = 0; i < Math.min(witness.length, 20); i++) {
            console.log(`witness[${i}]: ${witness[i]}`);
        }

        // The output should be at witness[1]
        console.log(`\n🎯 Circuit output (witness[1]): ${witness[1]}`);

        // Now let's test with the actual generated Poseidon hash
        const generatedHash = witness[2]; // Poseidon output should be here
        console.log(`📊 Generated Poseidon hash: ${generatedHash}`);

        // Test with matching nullifier
        const matchingInputs = {
            ...inputs,
            nullifierHash: generatedHash.toString()
        };

        console.log("\n🧪 Testing with matching nullifier:");
        console.log(`Setting nullifierHash to: ${matchingInputs.nullifierHash}`);

        const matchingWitness = await witnessCalculator.calculateWitness(matchingInputs, true);
        console.log(`🎯 Output with matching nullifier: ${matchingWitness[1]}`);

        if (Number(matchingWitness[1]) === 1) {
            console.log("✅ SUCCESS! Circuit works when nullifiers match");
        } else {
            console.log("❌ Still not working - deeper issue in circuit logic");

            // Let's check the IsEqual component
            console.log("\n🔍 Checking IsEqual component:");
            console.log(`Input 1 (generated): ${matchingWitness[2]}`);
            console.log(`Input 2 (provided): ${matchingInputs.nullifierHash}`);
            console.log(`Are they equal? ${matchingWitness[2].toString() === matchingInputs.nullifierHash}`);
        }

    } catch (error) {
        console.error("❌ Witness inspection error:", error);
    }
}

if (require.main === module) {
    inspectWitness();
}