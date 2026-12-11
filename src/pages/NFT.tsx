import { useEffect, useMemo, useState } from 'react';
import Header from '@/components/Header';
import { useAccount, useConnect, usePublicClient, useSendTransaction, useSwitchChain, useWalletClient } from 'wagmi';
import { formatUnits } from 'viem';
import type { Chain as OpenSeaNetwork, Listing } from '@opensea/sdk/viem';
import { ArrowLeft, ExternalLink, Heart, Image, Loader2, Search, Sparkles, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { createOpenSeaMarketplaceClient } from '@/services/openSeaMarketplace';

type NftChain = 'ethereum' | 'base' | 'polygon';
type PageMode = 'market' | 'wallet' | 'drops' | 'create';
type NftRecord = {
  identifier: string;
  contract: string;
  chain: string;
  name?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  displayImageUrl?: string | null;
  collection: string;
  openseaUrl?: string;
};
type NftCollection = {
  collection: string;
  name: string;
  imageUrl?: string | null;
  bannerImageUrl?: string | null;
  openseaUrl: string;
  category?: string | null;
  contracts?: Array<{ chain: string; address: string }>;
};
type NftDrop = {
  chain: string;
  collectionName?: string | null;
  collectionSlug: string;
  contractAddress: string;
  imageUrl?: string | null;
  isMinting: boolean;
  openseaUrl: string;
  activeStage?: { price?: string; priceCurrencyAddress?: string; label?: string; maxPerWallet?: string; startTime?: string } | null;
  nextStage?: { price?: string; priceCurrencyAddress?: string; label?: string; startTime?: string } | null;
};
type ListedNft = { listing: Listing; nft?: NftRecord };

const networks: Array<{ id: NftChain; name: string; chainId: number; currency: string }> = [
  { id: 'ethereum', name: 'Ethereum', chainId: 1, currency: 'ETH' },
  { id: 'base', name: 'Base', chainId: 8453, currency: 'ETH' },
  { id: 'polygon', name: 'Polygon', chainId: 137, currency: 'POL' },
];

function priceLabel(listing: Listing) {
  const price = listing.price?.current;
  if (!price?.value) return 'Price unavailable';
  try {
    const rawAmount = formatUnits(BigInt(price.value), price.decimals ?? 18);
    const amount = rawAmount.includes('.') ? rawAmount.replace(/0+$/, '').replace(/\.$/, '') : rawAmount;
    const symbol = price.currency && !price.currency.startsWith('0x')
      ? price.currency
      : networks.find((network) => network.id === listing.chain)?.currency ?? listing.chain.toUpperCase();
    return `${amount} ${symbol}`;
  } catch {
    return 'Price unavailable';
  }
}

const NFT = () => {
  const [mode, setMode] = useState<PageMode>('market');
  const [chain, setChain] = useState<NftChain>('ethereum');
  const [query, setQuery] = useState('');
  const [collections, setCollections] = useState<NftCollection[]>([]);
  const [selectedCollection, setSelectedCollection] = useState<NftCollection | null>(null);
  const [listings, setListings] = useState<ListedNft[]>([]);
  const [listingCursor, setListingCursor] = useState<string>();
  const [ownedNfts, setOwnedNfts] = useState<NftRecord[]>([]);
  const [drops, setDrops] = useState<NftDrop[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [favorites, setFavorites] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('nft-favorites') ?? '[]') as string[]; } catch { return []; }
  });
  const [selectedListing, setSelectedListing] = useState<ListedNft | null>(null);
  const [selectedNft, setSelectedNft] = useState<NftRecord | null>(null);
  const [salePrice, setSalePrice] = useState('');
  const [saleDuration, setSaleDuration] = useState('7');
  const [saleCurrency, setSaleCurrency] = useState('');
  const [collectionName, setCollectionName] = useState('');
  const [collectionSymbol, setCollectionSymbol] = useState('');
  const [createdContract, setCreatedContract] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const { address, chainId: connectedChainId, isConnected } = useAccount();
  const { connectors, connect, isPending: isConnecting } = useConnect();
  const { data: walletClient } = useWalletClient();
  const { switchChainAsync, isPending: isSwitchingChain } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const activeNetwork = networks.find((network) => network.id === chain) ?? networks[0];
  const publicClient = usePublicClient({ chainId: activeNetwork.chainId });
  const walletClientForChain = walletClient?.chain.id === activeNetwork.chainId ? walletClient : undefined;
  const marketplace = useMemo(() => publicClient
    ? createOpenSeaMarketplaceClient(chain, publicClient, walletClientForChain)
    : null, [chain, publicClient, walletClientForChain]);

  useEffect(() => {
    let current = true;
    const load = async () => {
      if (!marketplace) return;
      setLoading(true);
      setErrorMessage('');
      try {
        if (mode === 'market' && !selectedCollection) {
          const response = await marketplace.api.collections.getTrendingCollections({ timeframe: 'one_day', chains: [chain], limit: 30 });
          if (current) setCollections(response.collections as NftCollection[]);
        } else if (mode === 'market' && selectedCollection) {
          const [listingResponse, nftResponse] = await Promise.all([
            marketplace.api.listings.getBestListings(selectedCollection.collection, 30),
            marketplace.api.nfts.getNFTsByCollection(selectedCollection.collection, 100),
          ]);
          if (current) {
            const nftById = new Map(nftResponse.nfts.map((entry) => {
              const nft = { ...entry, chain } as NftRecord;
              return [`${nft.contract.toLowerCase()}:${nft.identifier}`, nft];
            }));
            setListings(listingResponse.listings.map((listing) => {
              const asset = listing.asset;
              const nft = asset ? nftById.get(`${asset.contract.toLowerCase()}:${asset.identifier}`) : undefined;
              return { listing, nft };
            }));
            setListingCursor(listingResponse.next);
          }
        } else if (mode === 'wallet' && address) {
          const response = await marketplace.api.nfts.getNFTsByAccount(address, 100, undefined, chain as OpenSeaNetwork);
          if (current) setOwnedNfts(response.nfts.map((entry) => ({ ...entry, chain }) as NftRecord));
        } else if (mode === 'drops') {
          const response = await marketplace.api.drops.getDrops({ type: 'featured', chains: [chain], limit: 30 });
          if (current) setDrops(response.drops as NftDrop[]);
        }
      } catch (error) {
        if (current) setErrorMessage(error instanceof Error ? error.message : 'Could not load OpenSea data.');
      } finally {
        if (current) setLoading(false);
      }
    };
    void load();
    return () => { current = false; };
  }, [marketplace, mode, chain, address, selectedCollection, reloadKey]);

  const visibleCollections = useMemo(() => {
    const term = query.trim().toLowerCase();
    return collections.filter((collection) => `${collection.name} ${collection.collection}`.toLowerCase().includes(term));
  }, [collections, query]);
  const visibleListings = useMemo(() => {
    const term = query.trim().toLowerCase();
    return listings.filter(({ listing, nft }) => `${nft?.name ?? ''} ${nft?.identifier ?? listing.asset?.identifier ?? ''}`.toLowerCase().includes(term));
  }, [listings, query]);
  const visibleOwnedNfts = useMemo(() => {
    const term = query.trim().toLowerCase();
    return ownedNfts.filter((nft) => `${nft.name ?? ''} ${nft.collection}`.toLowerCase().includes(term));
  }, [ownedNfts, query]);
  const visibleDrops = useMemo(() => {
    const term = query.trim().toLowerCase();
    return drops.filter((drop) => `${drop.collectionName ?? ''} ${drop.collectionSlug}`.toLowerCase().includes(term));
  }, [drops, query]);

  useEffect(() => {
    let current = true;
    if (!selectedNft || !marketplace) return () => { current = false; };
    setSaleCurrency('');
    marketplace.api.collections.getCollection(selectedNft.collection).then((collection) => {
      if (current) setSaleCurrency(collection.pricingCurrencies?.listingCurrency?.symbol ?? networks.find((network) => network.id === selectedNft.chain)?.currency ?? '');
    }).catch(() => {
      if (current) setErrorMessage('Could not load this collection’s listing currency. Try again before creating the listing.');
    });
    return () => { current = false; };
  }, [selectedNft, marketplace]);

  const toggleFavorite = (key: string) => {
    const next = favorites.includes(key) ? favorites.filter((item) => item !== key) : [...favorites, key];
    setFavorites(next);
    localStorage.setItem('nft-favorites', JSON.stringify(next));
  };

  const requireWalletOnNetwork = async (targetChain: NftChain) => {
    if (!address) throw new Error('Connect a wallet before continuing.');
    const target = networks.find((network) => network.id === targetChain)!;
    if (connectedChainId !== target.chainId) {
      await switchChainAsync({ chainId: target.chainId });
      throw new Error(`Wallet switched to ${target.name}. Retry the action to confirm the transaction.`);
    }
  };

  const buyListing = async () => {
    if (!selectedListing || !marketplace || !address) return;
    setBusy(true);
    setNotice('');
    setErrorMessage('');
    try {
      await requireWalletOnNetwork(selectedListing.listing.chain as NftChain);
      const hash = await marketplace.fulfillOrder({ order: selectedListing.listing, accountAddress: address });
      setNotice(`Purchase confirmed on the blockchain: ${hash}`);
      setSelectedListing(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The purchase could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const listNftForSale = async () => {
    if (!selectedNft || !marketplace || !address) return;
    const amount = Number(salePrice);
    if (!Number.isFinite(amount) || amount <= 0) {
      setErrorMessage('Enter a price greater than zero.');
      return;
    }
    setBusy(true);
    setNotice('');
    setErrorMessage('');
    try {
      await requireWalletOnNetwork(selectedNft.chain as NftChain);
      const expirationTime = Math.floor(Date.now() / 1000) + Number(saleDuration) * 24 * 60 * 60;
      const listing = await marketplace.createListing({
        asset: { tokenAddress: selectedNft.contract, tokenId: selectedNft.identifier },
        accountAddress: address,
        amount: salePrice,
        expirationTime,
      });
      setNotice(`${selectedNft.name ?? `NFT #${selectedNft.identifier}`} is now listed on OpenSea for ${priceLabel(listing)}.`);
      setSelectedNft(null);
      setSalePrice('');
      setReloadKey((key) => key + 1);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The listing could not be created.');
    } finally {
      setBusy(false);
    }
  };

  const mintDrop = async (drop: NftDrop) => {
    if (!marketplace || !address) {
      setErrorMessage('Connect a wallet to mint.');
      return;
    }
    setBusy(true);
    setNotice('');
    setErrorMessage('');
    try {
      await requireWalletOnNetwork(drop.chain as NftChain);
      const transaction = await marketplace.api.drops.buildMintTransaction(drop.collectionSlug, { minter: address, quantity: 1 });
      const targetChain = networks.find((network) => network.id === drop.chain);
      if (!targetChain) throw new Error('This network is not configured in the app wallet.');
      const hash = await sendTransactionAsync({
        account: address,
        chainId: targetChain.chainId,
        to: transaction.to as `0x${string}`,
        data: transaction.data as `0x${string}`,
        value: BigInt(transaction.value),
      });
      setNotice(`Mint transaction submitted: ${hash}. Waiting for confirmation…`);
      const receipt = await publicClient?.waitForTransactionReceipt({ hash });
      if (receipt?.status === 'success') setNotice(`Mint confirmed on the blockchain: ${hash}`);
      else if (receipt?.status === 'reverted') throw new Error('The mint transaction was reverted by the contract.');
      setReloadKey((key) => key + 1);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The mint could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const createCollectionContract = async () => {
    if (!marketplace || !address) {
      setErrorMessage('Connect the wallet that will own the contract.');
      return;
    }
    if (!collectionName.trim() || !/^[a-zA-Z0-9]{2,10}$/.test(collectionSymbol.trim())) {
      setErrorMessage('Enter a name and a symbol with 2 to 10 alphanumeric characters.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    setNotice('');
    setCreatedContract('');
    try {
      await requireWalletOnNetwork(chain);
      const transaction = await marketplace.api.drops.deployDropContract({
        chain: chain as OpenSeaNetwork,
        contractName: collectionName.trim(),
        contractSymbol: collectionSymbol.trim().toUpperCase(),
        dropType: 'seadrop_v1_erc721',
        tokenType: 'erc721_clone',
        sender: address,
      });
      const targetChain = networks.find((network) => network.id === chain)!;
      const hash = await sendTransactionAsync({
        account: address,
        chainId: targetChain.chainId,
        to: transaction.to as `0x${string}` | undefined,
        data: transaction.data as `0x${string}`,
        value: BigInt(transaction.value),
      });
      setNotice(`Deployment confirmed on the blockchain: ${hash}. Retrieving the contract address…`);
      const receipt = await publicClient?.waitForTransactionReceipt({ hash });
      if (receipt?.status === 'reverted') throw new Error('The contract deployment was reverted by the blockchain.');
      let deployedContract: string | null = null;
      for (let attempt = 0; attempt < 8 && !deployedContract; attempt += 1) {
        const status = await marketplace.api.drops.getDeployReceipt(chain as OpenSeaNetwork, hash);
        if (status.status === 'failed') throw new Error('OpenSea reported that deployment failed.');
        deployedContract = status.contractAddress ?? null;
        if (!deployedContract && attempt < 7) await new Promise((resolve) => window.setTimeout(resolve, 2500));
      }
      if (!deployedContract) throw new Error(`The contract was deployed, but OpenSea has not returned its address yet. Transaction: ${hash}`);
      setCreatedContract(deployedContract);
      setNotice(`Collection created on ${networks.find((network) => network.id === chain)?.name}. Add its metadata and configure the drop in OpenSea Studio.`);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The contract could not be created.');
    } finally {
      setBusy(false);
    }
  };

  const loadMoreListings = async () => {
    if (!marketplace || !selectedCollection || !listingCursor) return;
    setBusy(true);
    try {
      const response = await marketplace.api.listings.getBestListings(selectedCollection.collection, 30, listingCursor);
      const nftResponse = await marketplace.api.nfts.getNFTsBatch({
        identifiers: response.listings.flatMap((listing) => listing.asset ? [{ chain: listing.chain, contractAddress: listing.asset.contract, tokenId: listing.asset.identifier }] : []),
      });
      const nftById = new Map(nftResponse.nfts.map((entry) => {
        const nft = { ...entry, chain } as NftRecord;
        return [`${nft.contract.toLowerCase()}:${nft.identifier}`, nft];
      }));
      setListings((current) => [...current, ...response.listings.map((listing) => {
        const asset = listing.asset;
        return { listing, nft: asset ? nftById.get(`${asset.contract.toLowerCase()}:${asset.identifier}`) : undefined };
      })]);
      setListingCursor(response.next);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load more listings.');
    } finally {
      setBusy(false);
    }
  };

  const setModeAndReset = (next: PageMode) => {
    setMode(next);
    setSelectedCollection(null);
    setQuery('');
    setErrorMessage('');
    setNotice('');
  };

  return (
    <div className="min-h-screin bg-[#08090c] text-white">
      <Header />
      <main className="mx-auto max-w-7xl px-4 pb-20 pt-28 sm:px-6 lg:px-8">
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-violet-950/70 via-[#11121a] to-cyan-950/40 p-7 sm:p-12">
          <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-violet-500/20 blur-3xl" />
          <div className="relative grid gap-8 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/10 px-3 py-1 text-xs font-medium text-violet-200"><Sparkles className="h-3.5 w-3.5" /> OpenSea Marketplace</span>
              <h1 className="mt-5 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">Explore and trade <span className="text-violet-300">real NFTs.</span></h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-gray-300 sm:text-base">Live prices and availability. Purchases, sales, and mints are submitted through your wallet and confirmed on the blockchain.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/30 p-5 md:min-w-72">
              <div className="flex items-center gap-3"><div className="rounded-xl bg-violet-400/15 p-2.5 text-violet-200"><Wallet className="h-5 w-5" /></div><div><p className="font-semibold">Your wallet</p><p className="text-xs text-gray-400">{isConnected ? `${activeNetwork.name} · ${address?.slice(0, 6)}…${address?.slice(-4)}` : 'Connect a wallet to trade'}</p></div></div>
              {isConnected ? <Button onClick={() => switchChainAsync({ chainId: activeNetwork.chainId }).catch((error) => setErrorMessage(error.message))} disabled={connectedChainId === activeNetwork.chainId || isSwitchingChain} variant="outline" className="mt-4 w-full border-white/15 bg-transparent text-white hover:bg-white/10">{isSwitchingChain ? 'Switching network…' : connectedChainId === activeNetwork.chainId ? 'Network ready' : `Switch to ${activeNetwork.name}`}</Button> : <div className="mt-4 grid gap-2">{connectors.map((connector) => <Button key={connector.uid} onClick={() => connect({ connector })} disabled={isConnecting} className="w-full bg-violet-600 text-white hover:bg-violet-500">{isConnecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wallet className="mr-2 h-4 w-4" />}{connector.name}</Button>)}</div>}
            </div>
          </div>
        </section>

        <section className="mt-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div><h2 className="text-2xl font-semibold">NFT Marketplace</h2><p className="mt-1 text-sm text-gray-400">Listings, prices, and images provided by OpenSea.</p></div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="w-full border-white/10 bg-white/5 pl-9 text-white placeholder:text-gray-500 sm:w-56" /></label>
              <select aria-label="Blockchain network" value={chain} onChange={(event) => setChain(event.target.value as NftChain)} className="rounded-md border border-white/10 bg-[#14151b] px-3 py-2 text-sm text-gray-200">{networks.map((network) => <option key={network.id} value={network.id}>{network.name}</option>)}</select>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-b border-white/10 pb-3">
            <Button onClick={() => setModeAndReset('market')} variant={mode === 'market' ? 'default' : 'ghost'} className={mode === 'market' ? 'bg-violet-600 text-white hover:bg-violet-500' : 'text-gray-400 hover:text-white'}>Buy</Button>
            <Button onClick={() => setModeAndReset('wallet')} variant={mode === 'wallet' ? 'default' : 'ghost'} className={mode === 'wallet' ? 'bg-violet-600 text-white hover:bg-violet-500' : 'text-gray-400 hover:text-white'}>My NFTs · Sell</Button>
            <Button onClick={() => setModeAndReset('drops')} variant={mode === 'drops' ? 'default' : 'ghost'} className={mode === 'drops' ? 'bg-violet-600 text-white hover:bg-violet-500' : 'text-gray-400 hover:text-white'}>Live Mints</Button>
            <Button onClick={() => setModeAndReset('create')} variant={mode === 'create' ? 'default' : 'ghost'} className={mode === 'create' ? 'bg-violet-600 text-white hover:bg-violet-500' : 'text-gray-400 hover:text-white'}>Create a Collection</Button>
          </div>

          {notice && <div role="status" className="mt-4 break-all rounded-lg border border-emerald-400/20 bg-emerald-950/20 p-3 text-sm text-emerald-200">{notice}</div>}
          {errorMessage && <div role="alert" className="mt-4 break-words rounded-lg border border-red-400/20 bg-red-950/20 p-3 text-sm text-red-200">{errorMessage}</div>}

          {mode === 'market' && selectedCollection && <div className="mt-5 flex items-center justify-between gap-4"><Button onClick={() => { setSelectedCollection(null); setListings([]); setQuery(''); }} variant="ghost" className="px-0 text-violet-300 hover:bg-transparent hover:text-violet-200"><ArrowLeft className="mr-2 h-4 w-4" /> Trending collections</Button><p className="truncate text-lg font-semibold">{selectedCollection.name}</p></div>}

          {loading ? <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-violet-300" aria-label="Loading" /></div>
            : errorMessage ? null
              : mode === 'market' && !selectedCollection ? visibleCollections.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{visibleCollections.map((collection) => {
                const favoriteKey = `collection:${collection.collection}`;
                const collectionChain = collection.contracts?.[0]?.chain ?? chain;
                return <article key={collection.collection} className="group overflow-hidden rounded-2xl border border-white/10 bg-[#111218] transition hover:-translate-y-1 hover:border-violet-300/30">
                  <button type="button" onClick={() => { setChain(networks.some((network) => network.id === collectionChain) ? collectionChain as NftChain : chain); setSelectedCollection(collection); }} className="block w-full text-left"><div className="relative aspect-[4/3] overflow-hidden bg-white/5">{collection.imageUrl ? <img src={collection.imageUrl} alt={collection.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center text-gray-600"><Image className="h-10 w-10" /></div>}<span className="absolute bottom-3 left-3 rounded-full bg-black/65 px-2.5 py-1 text-xs capitalize text-white backdrop-blur">{collectionChain}</span></div><div className="p-4"><p className="text-xs text-gray-400">{collection.category || 'Collection OpenSea'}</p><h3 className="mt-1 truncate font-semibold">{collection.name}</h3><p className="mt-2 text-sm text-violet-300">View items and prices →</p></div></button>
                  <button type="button" onClick={() => toggleFavorite(favoriteKey)} aria-label={favorites.includes(favoriteKey) ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={favorites.includes(favoriteKey)} className="absolute right-3 top-3 rounded-full border border-white/20 bg-black/60 p-2 backdrop-blur hover:bg-black/80"><Heart className={`h-4 w-4 ${favorites.includes(favoriteKey) ? 'fill-pink-400 text-pink-400' : 'text-white'}`} /></button>
                </article>;
              })}</div> : <EmptyState text="No collections match your search." />
                : mode === 'market' && selectedCollection ? visibleListings.length ? <><div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{visibleListings.map(({ listing, nft }) => {
                  const identifier = listing.asset?.identifier ?? nft?.identifier ?? '';
                  const assetKey = `${listing.chain}:${listing.asset?.contract ?? ''}:${identifier}`;
                  const title = nft?.name || `NFT #${identifier}`;
                  const imageUrl = nft?.displayImageUrl || nft?.imageUrl;
                  const favoriteKey = `listing:${assetKey}`;
                  return <article key={assetKey} className="overflow-hidden rounded-2xl border border-white/10 bg-[#111218]">
                    <div className="relative aspect-[4/3] overflow-hidden bg-white/5">{imageUrl ? <img src={imageUrl} alt={title} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-gray-600"><Image className="h-10 w-10" /></div>}<span className="absolute bottom-3 left-3 rounded-full bg-black/65 px-2.5 py-1 text-xs capitalize text-white">{listing.chain}</span><button type="button" onClick={() => toggleFavorite(favoriteKey)} aria-label={favorites.includes(favoriteKey) ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={favorites.includes(favoriteKey)} className="absolute right-3 top-3 rounded-full border border-white/20 bg-black/60 p-2"><Heart className={`h-4 w-4 ${favorites.includes(favoriteKey) ? 'fill-pink-400 text-pink-400' : 'text-white'}`} /></button></div>
                    <div className="p-4"><p className="text-xs text-gray-400">{selectedCollection.name} · active listing</p><h3 className="mt-1 truncate font-semibold" title={title}>{title}</h3><p className="mt-3 text-xs text-gray-500">Current price</p><p className="text-xl font-bold text-white">{priceLabel(listing)}</p><div className="mt-4 flex gap-2"><Button onClick={() => setSelectedListing({ listing, nft })} disabled={!address || listing.status !== 'ACTIVE'} className="flex-1 bg-violet-600 text-white hover:bg-violet-500">Buy</Button><a href={nft?.openseaUrl ?? selectedCollection.openseaUrl} target="_blank" rel="noreferrer" aria-label="View on OpenSea" className="inline-flex items-center justify-center rounded-md border border-white/10 px-3 text-violet-300 hover:bg-white/5"><ExternalLink className="h-4 w-4" /></a></div></div>
                  </article>;
                })}</div>{listingCursor && <div className="mt-8 text-center"><Button onClick={loadMoreListings} disabled={busy} variant="outline" className="border-white/15 bg-transparent text-white hover:bg-white/10">{busy ? 'Loading…' : 'Load more listings'}</Button></div>}</> : <EmptyState text="No active listings for this collection." />
                  : mode === 'wallet' ? !address ? <EmptyState text="Connect your wallet to view and sell your NFTs." /> : visibleOwnedNfts.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{visibleOwnedNfts.map((nft) => {
                    const title = nft.name || `NFT #${nft.identifier}`;
                    const favoriteKey = `owned:${nft.chain}:${nft.contract}:${nft.identifier}`;
                    return <article key={favoriteKey} className="overflow-hidden rounded-2xl border border-white/10 bg-[#111218]"><div className="relative aspect-[4/3] overflow-hidden bg-white/5">{(nft.displayImageUrl || nft.imageUrl) ? <img src={nft.displayImageUrl || nft.imageUrl || ''} alt={title} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-gray-600"><Image className="h-10 w-10" /></div>}<button type="button" onClick={() => toggleFavorite(favoriteKey)} aria-label={favorites.includes(favoriteKey) ? 'Remove from favorites' : 'Add to favorites'} className="absolute right-3 top-3 rounded-full border border-white/20 bg-black/60 p-2"><Heart className={`h-4 w-4 ${favorites.includes(favoriteKey) ? 'fill-pink-400 text-pink-400' : 'text-white'}`} /></button></div><div className="p-4"><p className="text-xs text-gray-400">{nft.collection} · {nft.chain}</p><h3 className="mt-1 truncate font-semibold">{title}</h3><Button onClick={() => { setSelectedNft(nft); setSalePrice(''); setErrorMessage(''); }} className="mt-4 w-full bg-violet-600 text-white hover:bg-violet-500">List for Sale</Button></div></article>;
                  })}</div> : <EmptyState text="No NFTs found for this wallet on this network." />
                    : mode === 'drops' && visibleDrops.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{visibleDrops.map((drop) => {
                      const stage = drop.activeStage ?? drop.nextStage;
                      const currency = stage?.priceCurrencyAddress === '0x0000000000000000000000000000000000000000'
                        ? networks.find((network) => network.id === drop.chain)?.currency
                        : stage?.priceCurrencyAddress ? `jeton ${stage.priceCurrencyAddress.slice(0, 6)}…${stage.priceCurrencyAddress.slice(-4)}` : undefined;
                      const stagePrice = stage?.price ? `${stage.price} ${currency ?? ''}` : 'Price shown by OpenSea';
                      const mintStartsAt = drop.activeStage?.startTime ?? drop.nextStage?.startTime;
                      return <article key={drop.collectionSlug} className="overflow-hidden rounded-2xl border border-white/10 bg-[#111218]"><div className="relative aspect-[4/3] overflow-hidden bg-white/5">{drop.imageUrl ? <img src={drop.imageUrl} alt={drop.collectionName || drop.collectionSlug} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-gray-600"><Image className="h-10 w-10" /></div>}<span className="absolute bottom-3 left-3 rounded-full bg-black/65 px-2.5 py-1 text-xs capitalize text-white">{drop.chain}</span></div><div className="p-4"><p className="text-xs text-gray-400">{drop.isMinting ? stage?.label || 'Live Mints' : stage?.label || 'Upcoming mint'}</p><h3 className="mt-1 truncate font-semibold">{drop.collectionName || drop.collectionSlug}</h3><p className="mt-3 text-sm text-gray-300">{drop.isMinting ? `Mint price: ${stagePrice}` : mintStartsAt ? `Starts: ${new Date(mintStartsAt).toLocaleString('en-US')}` : 'No public mint is currently active'}</p><div className="mt-4 flex gap-2"><Button onClick={() => mintDrop(drop)} disabled={busy || !drop.isMinting || !address} className="flex-1 bg-violet-600 text-white hover:bg-violet-500">{busy ? 'Preparing…' : 'Mint 1 NFT'}</Button><a href={drop.openseaUrl} target="_blank" rel="noreferrer" aria-label="View drop on OpenSea" className="inline-flex items-center justify-center rounded-md border border-white/10 px-3 text-violet-300 hover:bg-white/5"><ExternalLink className="h-4 w-4" /></a></div></div></article>;
                    })}</div> : mode === 'drops' ? <EmptyState text="No drops match your search on this network." />
                      : <div className="mx-auto mt-8 max-w-2xl rounded-2xl border border-white/10 bg-[#111218] p-6 sm:p-8"><h3 className="text-xl font-semibold">Deploy an ERC-721 collection</h3><p className="mt-2 text-sm leading-6 text-gray-400">This deploys a real SeaDrop contract on the selected network. Your wallet will pay the network fee and become the contract owner. After confirmation, open OpenSea Studio to add media and metadata, then configure and publish the drop.</p><div className="mt-6 grid gap-4"><label className="text-sm text-gray-300">Collection name<Input value={collectionName} onChange={(event) => setCollectionName(event.target.value)} maxLength={80} placeholder="My Collection" className="mt-2 border-white/10 bg-white/5 text-white" /></label><label className="text-sm text-gray-300">Contract symbol<Input value={collectionSymbol} onChange={(event) => setCollectionSymbol(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))} maxLength={10} placeholder="NFT" className="mt-2 border-white/10 bg-white/5 text-white" /></label><Button onClick={createCollectionContract} disabled={busy || !address || !collectionName.trim() || collectionSymbol.trim().length < 2} className="mt-1 bg-violet-600 text-white hover:bg-violet-500">{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Deploy contract on {activeNetwork.name}</Button></div>{createdContract && <div className="mt-5 rounded-lg bg-white/5 p-4"><p className="text-sm font-medium">Contract deployed</p><p className="mt-2 break-all font-mono text-xs text-gray-300">{createdContract}</p><a className="mt-3 inline-flex items-center gap-2 text-sm text-violet-300 hover:text-violet-200" href="https://opensea.io/studio" target="_blank" rel="noreferrer">Continue in OpenSea Studio <ExternalLink className="h-4 w-4" /></a></div>}</div>}

          <p className="mt-6 text-center text-xs text-gray-500">Purchases and mints are real blockchain transactions. Check the network and price in your wallet before signing.</p>
        </section>
      </main>

      <Dialog open={Boolean(selectedListing)} onOpenChange={(open) => !open && setSelectedListing(null)}>
        <DialogContent className="border-white/10 bg-[#111218] text-white"><DialogHeader><DialogTitle>Confirm purchase</DialogTitle><DialogDescription className="text-gray-400">{selectedListing?.nft?.name ?? `NFT #${selectedListing?.listing.asset?.identifier}`} on {selectedListing?.listing.chain}. Your wallet will show the exact transaction before you sign.</DialogDescription></DialogHeader><div className="rounded-lg bg-white/5 p-4"><p className="text-sm text-gray-400">Current OpenSea price</p><p className="mt-1 text-2xl font-bold">{selectedListing ? priceLabel(selectedListing.listing) : ''}</p></div><DialogFooter><Button variant="outline" onClick={() => setSelectedListing(null)} className="border-white/15 bg-transparent text-white hover:bg-white/10">Cancel</Button><Button onClick={buyListing} disabled={busy || !address} className="bg-violet-600 text-white hover:bg-violet-500">{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Confirm in wallet</Button></DialogFooter></DialogContent>
      </Dialog>

      <Dialog open={Boolean(selectedNft)} onOpenChange={(open) => !open && setSelectedNft(null)}>
        <DialogContent className="border-white/10 bg-[#111218] text-white"><DialogHeader><DialogTitle>List NFT for Sale</DialogTitle><DialogDescription className="text-gray-400">{selectedNft?.name ?? `NFT #${selectedNft?.identifier}`} — OpenSea will prepare the approvals and wallet signature.</DialogDescription></DialogHeader><div className="space-y-4"><label className="block text-sm text-gray-300">Price {saleCurrency ? `in ${saleCurrency}` : '· loading OpenSea currency…'}<Input type="number" min="0" step="any" value={salePrice} onChange={(event) => setSalePrice(event.target.value)} placeholder="0.05" className="mt-2 border-white/10 bg-white/5 text-white" /></label><label className="block text-sm text-gray-300">Listing duration<select value={saleDuration} onChange={(event) => setSaleDuration(event.target.value)} className="mt-2 w-full rounded-md border border-white/10 bg-[#14151b] px-3 py-2 text-sm text-gray-200"><option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option></select></label></div><DialogFooter><Button variant="outline" onClick={() => setSelectedNft(null)} className="border-white/15 bg-transparent text-white hover:bg-white/10">Cancel</Button><Button onClick={listNftForSale} disabled={busy || !salePrice || !address || !saleCurrency} className="bg-violet-600 text-white hover:bg-violet-500">{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Sign and list</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  );
};

const EmptyState = ({ text }: { text: string }) => <div className="mt-6 rounded-2xl border border-dashed border-white/15 py-16 text-center"><Image className="mx-auto h-8 w-8 text-gray-500" /><p className="mt-3 font-medium">{text}</p></div>;

export default NFT;
