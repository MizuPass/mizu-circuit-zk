pragma circom 2.0.0;

include "poseidon.circom";
include "comparators.circom";
include "mux1.circom";

/*
 * MizuPass Ticket Verification Circuit (Fixed)
 *
 * Public Inputs:
 * - eventId
 * - nullifierHash
 * - merkleRoot
 * - currentTimestamp
 *
 * Private Inputs:
 * - uniqueIdentifier
 * - ticketId
 * - ticketSecret
 * - merklePathElements[merkleDepth]
 * - merklePathIndices[merkleDepth]  // must be 0/1
 * - ticketTimestamp
 */

template TicketVerification(merkleDepth) {
    // Public inputs
    signal input eventId;
    signal input nullifierHash;
    signal input merkleRoot;
    signal input currentTimestamp;

    // Private inputs
    signal input uniqueIdentifier;
    signal input ticketId;
    signal input ticketSecret;
    signal input merklePathElements[merkleDepth];
    signal input merklePathIndices[merkleDepth];
    signal input ticketTimestamp;

    // Output
    signal output valid;

    // Hashers
    component ticketHasher = Poseidon(3);
    component nullifierHasher = Poseidon(2);
    component eventCommitment = Poseidon(2); // optional/demo

    // Ticket leaf: Poseidon(ticketId, uniqueIdentifier, ticketSecret)
    ticketHasher.inputs[0] <== ticketId;
    ticketHasher.inputs[1] <== uniqueIdentifier;
    ticketHasher.inputs[2] <== ticketSecret;

    // Nullifier: Poseidon(ticketId, uniqueIdentifier)
    nullifierHasher.inputs[0] <== ticketId;
    nullifierHasher.inputs[1] <== uniqueIdentifier;

    // Event commitment (not used downstream; fine to keep)
    eventCommitment.inputs[0] <== eventId;
    eventCommitment.inputs[1] <== uniqueIdentifier;

    // 1) Enforce nullifier equals public input
    component nullifierCheck = IsEqual();
    nullifierCheck.in[0] <== nullifierHasher.out;
    nullifierCheck.in[1] <== nullifierHash;

    // 2) Merkle inclusion
    component merkleVerifier = MerkleTreeChecker(merkleDepth);
    merkleVerifier.leaf <== ticketHasher.out;
    merkleVerifier.root <== merkleRoot;

    // Constrain pathIndices to be boolean without declaring signals in-loop
    // bi ∈ {0,1}  ⇔  bi * (1 - bi) == 0
    for (var i = 0; i < merkleDepth; i++) {
        merkleVerifier.pathElements[i] <== merklePathElements[i];
        merkleVerifier.pathIndices[i] <== merklePathIndices[i];
        merklePathIndices[i] * (1 - merklePathIndices[i]) === 0;
    }

    // 3) Time window: ticketTimestamp ≤ currentTimestamp ≤ ticketTimestamp + 30 days
    // 30 * 24 * 60 * 60 = 2,592,000
    signal tsPlusWindow;
    tsPlusWindow <== ticketTimestamp + 2592000;

    component notFuture = LessEqThan(64);
    notFuture.in[0] <== ticketTimestamp;
    notFuture.in[1] <== currentTimestamp;

    component withinWindow = LessEqThan(64);
    withinWindow.in[0] <== currentTimestamp;
    withinWindow.in[1] <== tsPlusWindow;

    // -------- Binding assertions ----------
    nullifierCheck.out === 1;
    merkleVerifier.out === 1;
    notFuture.out === 1;
    withinWindow.out === 1;

    // Expose a convenient flag (will be 1 if constraints hold)
    valid <== 1;
}

/*
 * Merkle Tree Checker
 */
template MerkleTreeChecker(levels) {
    signal input leaf;
    signal input root;
    signal input pathElements[levels];
    signal input pathIndices[levels];
    signal output out;

    component selectors[levels];
    component hashers[levels];

    for (var i = 0; i < levels; i++) {
        selectors[i] = DualMux();
        selectors[i].in[0] <== i == 0 ? leaf : hashers[i-1].out;
        selectors[i].in[1] <== pathElements[i];
        selectors[i].s <== pathIndices[i];

        hashers[i] = Poseidon(2);
        hashers[i].inputs[0] <== selectors[i].out[0];
        hashers[i].inputs[1] <== selectors[i].out[1];
    }

    component rootCheck = IsEqual();
    rootCheck.in[0] <== hashers[levels-1].out;
    rootCheck.in[1] <== root;
    out <== rootCheck.out;
}

/*
 * Dual multiplexer
 */
template DualMux() {
    signal input in[2];
    signal input s;
    signal output out[2];

    component mux0 = Mux1();
    component mux1 = Mux1();

    mux0.c[0] <== in[0];
    mux0.c[1] <== in[1];
    mux0.s <== s;

    mux1.c[0] <== in[1];
    mux1.c[1] <== in[0];
    mux1.s <== s;

    out[0] <== mux0.out;
    out[1] <== mux1.out;
}

// Main component with merkle depth 10
component main = TicketVerification(10);
