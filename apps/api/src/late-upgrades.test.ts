import { lateUpgradesContract } from './test/late-upgrades-contract.js';
import { createMemoryStore } from './memory-store.js';
lateUpgradesContract(createMemoryStore(), []);
