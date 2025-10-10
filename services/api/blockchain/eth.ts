// services/api/blockchain/eth.ts
import { ethers } from "ethers";

const RPC_URL = process.env.RPC_URL!;
const CHAIN_ID = Number(process.env.CHAIN_ID || "56"); // BSC Mainnet по умолчанию
const NFT_CONTRACT_ADDRESS = process.env.NFT_CONTRACT_ADDRESS!;

if (!RPC_URL) throw new Error("RPC_URL is not set");
if (!NFT_CONTRACT_ADDRESS) console.warn("[eth] NFT_CONTRACT_ADDRESS is not set yet");

export function getProvider() {
  return new ethers.JsonRpcProvider(RPC_URL);
}

const NFT721_ABI = [
  "function mintWithFee(address to, string uri) external payable returns (uint256)",
  "function mintFeeWei() view returns (uint256)",
  "function tokenIdTracker() view returns (uint256)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
];

// ✅ только чтение (без приватного ключа)
export function getNftContractReadOnly() {
  return new ethers.Contract(NFT_CONTRACT_ADDRESS, NFT721_ABI, getProvider());
}

// 📄 mintFeeWei и nextTokenId
export async function readContractSummary() {
  const c = getNftContractReadOnly();
  const [fee, nextId] = await Promise.all([
    c.mintFeeWei() as Promise<bigint>,
    c.tokenIdTracker() as Promise<bigint>,
  ]);
  return {
    address: NFT_CONTRACT_ADDRESS,
    chainId: CHAIN_ID,
    mintFeeWei: fee.toString(),
    nextTokenId: (nextId + 1n).toString(),
  };
}

export async function readMintFeeWei(): Promise<bigint> {
  const c = getNftContractReadOnly();
  return await c.mintFeeWei();
}
