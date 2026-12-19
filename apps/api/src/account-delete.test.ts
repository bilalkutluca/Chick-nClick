import { createMemoryStore } from './memory-store.js';
import { accountDeleteContract } from './test/account-delete-contract.js';

accountDeleteContract(createMemoryStore(), []);
