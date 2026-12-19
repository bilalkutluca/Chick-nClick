import { cosmeticsContract } from './test/cosmetics-contract.js';
import { createMemoryStore } from './memory-store.js';
cosmeticsContract(createMemoryStore(), []);
