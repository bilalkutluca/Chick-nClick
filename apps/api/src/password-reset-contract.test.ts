import { createMemoryStore } from './memory-store.js';
import { passwordResetContract } from './test/password-reset-contract.js';
passwordResetContract(createMemoryStore);
