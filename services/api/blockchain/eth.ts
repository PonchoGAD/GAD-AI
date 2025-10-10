import { ethers } from "ethers";

const RPC_URL = process.env.RPC_URL!;
const CHAIN_ID = Number(process.env.CHAIN_ID || "0");
const NFT_CONTRACT_ADDRESS = process.env.NFT_CONTRACT_ADDRESS!;
const PK = process.env.WALLET_PRIVATE_KEY;

// ✅ простая проверка формата приватного ключа
function isValidPk(pk?: string | null) {
  return !!pk && /^0x[0-9a-fA-F]{64}$/.test(pk);
}

if (!RPC_URL) throw new Error("RPC_URL is not set");
if (!NFT_CONTRACT_ADDRESS) console.warn("[eth] NFT_CONTRACT_ADDRESS is not set yet");

export function getProvider() {
  return new ethers.JsonRpcProvider(RPC_URL);
}

// 📌 не бросаем исключение в хелпере — проверяем формат заранее
export function getWallet() {
  if (!isValidPk(PK)) {
    throw new Error("WALLET_PRIVATE_KEY is not a valid hex private key (0x + 64 hex)");
  }
  return new ethers.Wallet(PK!, getProvider());
}

const NFT721_ABI = [
  "function mintWithFee(address to, string uri) external payable returns (uint256)",
  "function pause() external",
  "function unpause() external",
  "function setMintFeeWei(uint256 fee) external",
  "function setRoyalty(address receiver, uint96 bps) external",
  "function setVault(address v) external",
  "function mintFeeWei() view returns (uint256)",
  "function royaltyInfo(uint256 tokenId, uint256 salePrice) view returns (address receiver, uint256 amount)",
  "function tokenIdTracker() view returns (uint256)",
  "event Minted(address indexed to, uint256 indexed tokenId, string tokenURI)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
];

// ✅ read-only контракт для GET /config — не требует приватный ключ
export function getNftContractReadOnly() {
  if (!NFT_CONTRACT_ADDRESS) throw new Error("NFT_CONTRACT_ADDRESS is not set");
  return new ethers.Contract(NFT_CONTRACT_ADDRESS, NFT721_ABI, getProvider());
}

// write-контракт (с подписью)
export function getNftContract() {
  const w = getWallet();
  return new ethers.Contract(NFT_CONTRACT_ADDRESS, NFT721_ABI, w);
}

export async function readMintFeeWei(): Promise<bigint> {
  const c = getNftContractReadOnly();
  const fee: bigint = await c.mintFeeWei();
  return fee;
}

function extractTokenId(receipt: ethers.TransactionReceipt, contract: ethers.Contract) {
  let tokenId: string | null = null;
  for (const l of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(l);
      if (parsed?.name === "Transfer" && parsed.args?.from === ethers.ZeroAddress) {
        tokenId = (parsed.args?.tokenId as bigint).toString();
        break;
      }
      if (parsed?.name === "Minted") {
        tokenId = (parsed.args?.tokenId as bigint).toString();
        break;
      }
    } catch {}
  }
  return tokenId;
}

export async function mint721WithFee(to: string, tokenURI: string, feeWei?: bigint) {
  if (!isValidPk(PK)) {
    throw new Error("WALLET_PRIVATE_KEY is not a valid hex private key (0x + 64 hex)");
  }
  const contract = getNftContract();
  const value = feeWei ?? (await readMintFeeWei());
  const tx = await contract.mintWithFee(to, tokenURI, { value });
  const receipt = await tx.wait();
  const tokenId = extractTokenId(receipt, contract);
  return {
    hash: receipt.hash,
    tokenId,
    status: receipt.status,
    chainId: CHAIN_ID,
    valueSentWei: value.toString()
  };
}

// ✅ теперь читает без приватного ключа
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
    nextTokenId: (nextId + 1n).toString()
  };
}
