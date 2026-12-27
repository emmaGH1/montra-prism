import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  encodeFunctionData,
  http,
  keccak256,
  parseAbi,
  stringToHex,
  toBytes,
  zeroAddress,
} from 'viem';
import type { Address, OnChainCompositeState, OnChainFactoryState } from './types';

export const ELYSIUM_RPC = 'https://rpc.montramarkets.xyz';
export const ELYSIUM_RPC_FALLBACK = 'https://rpc.elysium.kinetiq.xyz';

export const ADDRESSES = {
  registry: '0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7' as Address,
  compositeFactory: '0x8263E6DA770ee872c48A57E934Fc633f519205ab' as Address,
  compositeZap: '0x8D92c4691A737840C7555Fc00FbbB84df5190490' as Address,
  whype: '0xbA876237B0F021A6c6D852d6c26E107997cC5E81' as Address,
  poolManager: '0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1' as Address,
} as const;

export const elysiumChain = defineChain({
  id: 99901,
  name: 'Elysium',
  nativeCurrency: {
    name: 'HYPE',
    symbol: 'HYPE',
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [ELYSIUM_RPC, ELYSIUM_RPC_FALLBACK],
    },
  },
  blockExplorers: {
    default: {
      name: 'Elysium Explorer',
      url: 'https://elysium.kinetiq.xyz',
    },
  },
});

export const registryAbi = parseAbi([
  'function get(bytes32 key) view returns (address)',
]);

export const factoryAbi = parseAbi([
  'function isComposite(address composite) view returns (bool)',
  'function count() view returns (uint256)',
  'function implementation() view returns (address)',
]);

export const compositeAbi = parseAbi([
  'function assets() view returns (address[])',
  'function claimMask() view returns (uint256)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
  'function previewMint(uint256 shares) view returns (uint256[])',
  'function previewRedeem(uint256 shares) view returns (uint256[])',
  'function harvest(uint256 mask)',
  'function redeem(uint256 shares, address to, uint256 skipMask, uint256[] minOut) returns (uint256[])',
]);

export const publicClient = createPublicClient({
  chain: elysiumChain,
  transport: http(ELYSIUM_RPC, { timeout: 12_000, retryCount: 1 }),
});

export async function resolveFactoryFromRegistry(): Promise<{
  address: Address;
  resolved: boolean;
}> {
  const key = stringToHex('compositeFactory', { size: 32 });

  try {
    const addr = await publicClient.readContract({
      address: ADDRESSES.registry,
      abi: registryAbi,
      functionName: 'get',
      args: [key],
    });
    if (addr && addr.toLowerCase() !== zeroAddress) {
      return { address: addr, resolved: true };
    }
  } catch {
    // Fallback to verified constant if registry call fails
  }

  // Secondary check in case a deployment migrates to hashed keys
  try {
    const hashedAddr = await publicClient.readContract({
      address: ADDRESSES.registry,
      abi: registryAbi,
      functionName: 'get',
      args: [keccak256(toBytes('compositeFactory'))],
    });
    if (hashedAddr && hashedAddr.toLowerCase() !== zeroAddress) {
      return { address: hashedAddr, resolved: true };
    }
  } catch {
    // Fallback to verified constant
  }

  return { address: ADDRESSES.compositeFactory, resolved: false };
}

export async function verifyFactoryOnChain(): Promise<OnChainFactoryState> {
  const [{ address: factoryAddress, resolved }, blockNumber] = await Promise.all([
    resolveFactoryFromRegistry(),
    publicClient.getBlockNumber(),
  ]);

  const [count, implementation] = await Promise.all([
    publicClient.readContract({
      address: factoryAddress,
      abi: factoryAbi,
      functionName: 'count',
    }),
    publicClient.readContract({
      address: factoryAddress,
      abi: factoryAbi,
      functionName: 'implementation',
    }),
  ]);

  return {
    factoryAddress,
    registryResolved: resolved,
    count: Number(count),
    implementation,
    blockNumber: Number(blockNumber),
  };
}

export async function verifyCompositeOnChain(
  compositeAddress: Address,
  sharesWei: bigint,
  userAddress?: Address | null,
  factoryAddress: Address = ADDRESSES.compositeFactory,
): Promise<OnChainCompositeState> {
  const [isComposite, assets, claimMask, totalSupply, previewRedeem, blockNumber, userBalance] =
    await Promise.all([
      publicClient.readContract({
        address: factoryAddress,
        abi: factoryAbi,
        functionName: 'isComposite',
        args: [compositeAddress],
      }),
      publicClient.readContract({
        address: compositeAddress,
        abi: compositeAbi,
        functionName: 'assets',
      }),
      publicClient.readContract({
        address: compositeAddress,
        abi: compositeAbi,
        functionName: 'claimMask',
      }),
      publicClient.readContract({
        address: compositeAddress,
        abi: compositeAbi,
        functionName: 'totalSupply',
      }),
      publicClient.readContract({
        address: compositeAddress,
        abi: compositeAbi,
        functionName: 'previewRedeem',
        args: [sharesWei],
      }),
      publicClient.getBlockNumber(),
      userAddress
        ? publicClient.readContract({
            address: compositeAddress,
            abi: compositeAbi,
            functionName: 'balanceOf',
            args: [userAddress],
          })
        : Promise.resolve(null),
    ]);

  return {
    isComposite,
    assets: [...assets],
    claimMask,
    totalSupply,
    previewRedeem: [...previewRedeem],
    userBalance,
    blockNumber: Number(blockNumber),
  };
}

export function encodeHarvestCalldata(mask: bigint): `0x${string}` {
  return encodeFunctionData({
    abi: compositeAbi,
    functionName: 'harvest',
    args: [mask],
  });
}

export function encodeRedeemCalldata(
  shares: bigint,
  to: Address,
  skipMask: bigint,
  minOut: bigint[],
): `0x${string}` {
  return encodeFunctionData({
    abi: compositeAbi,
    functionName: 'redeem',
    args: [shares, to, skipMask, minOut],
  });
}

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
}

function getEthereumProvider(): Eip1193Provider | null {
  const win = window as unknown as { ethereum?: Eip1193Provider };
  return win.ethereum ?? null;
}

export function hasInjectedWallet(): boolean {
  return typeof window !== 'undefined' && getEthereumProvider() !== null;
}

export async function connectWallet(): Promise<{ address: Address; chainId: number }> {
  const provider = getEthereumProvider();
  if (!provider) {
    throw new Error('No browser wallet detected. Install Rabby, MetaMask, or a compatible EIP-1193 wallet.');
  }

  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
  if (!accounts || accounts.length === 0) {
    throw new Error('Wallet connection was cancelled.');
  }
  const chainHex = (await provider.request({ method: 'eth_chainId' })) as string;
  return {
    address: accounts[0] as Address,
    chainId: parseInt(chainHex, 16),
  };
}

export async function readWalletChainId(): Promise<number | null> {
  const provider = getEthereumProvider();
  if (!provider) return null;
  const chainHex = (await provider.request({ method: 'eth_chainId' })) as string;
  return parseInt(chainHex, 16);
}

export async function ensureElysiumNetwork(): Promise<void> {
  const provider = getEthereumProvider();
  if (!provider) throw new Error('No browser wallet detected.');

  const hexChainId = '0x1863d'; // 99901
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: hexChainId,
            chainName: 'Elysium',
            nativeCurrency: { name: 'HYPE', symbol: 'HYPE', decimals: 18 },
            rpcUrls: [ELYSIUM_RPC, ELYSIUM_RPC_FALLBACK],
            blockExplorerUrls: ['https://elysium.kinetiq.xyz'],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export async function sendHarvestTx(
  compositeAddress: Address,
  mask: bigint,
  account: Address,
): Promise<`0x${string}`> {
  const provider = getEthereumProvider();
  if (!provider) throw new Error('No browser wallet detected.');
  await ensureElysiumNetwork();

  const walletClient = createWalletClient({
    account,
    chain: elysiumChain,
    transport: custom(provider),
  });

  return walletClient.writeContract({
    address: compositeAddress,
    abi: compositeAbi,
    functionName: 'harvest',
    args: [mask],
    account,
    chain: elysiumChain,
  });
}

export async function sendRedeemTx(
  compositeAddress: Address,
  shares: bigint,
  to: Address,
  skipMask: bigint,
  minOut: bigint[],
  account: Address,
): Promise<`0x${string}`> {
  const provider = getEthereumProvider();
  if (!provider) throw new Error('No browser wallet detected.');
  await ensureElysiumNetwork();

  const walletClient = createWalletClient({
    account,
    chain: elysiumChain,
    transport: custom(provider),
  });

  return walletClient.writeContract({
    address: compositeAddress,
    abi: compositeAbi,
    functionName: 'redeem',
    args: [shares, to, skipMask, minOut],
    account,
    chain: elysiumChain,
  });
}
