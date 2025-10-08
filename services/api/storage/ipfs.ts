// Stubs for IPFS/Arweave/S3 storage. Replace with actual client.
export async function pinToIPFS(bufferOrUrl: string | Buffer) {
  // TODO: implement IPFS pin
  return { cid: "bafy..." };
}

export async function getIPFSUrl(cid: string) {
  return `https://ipfs.io/ipfs/${cid}`;
}
