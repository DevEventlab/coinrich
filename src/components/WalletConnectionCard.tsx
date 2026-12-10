import { useState } from 'react';
import { useAccount, useBalance, useConnect, useDisconnect } from 'wagmi';
import { AlertCircle, Copy, ExternalLink, Loader2, Wallet, Unplug } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { config, walletConnectProjectId } from '@/integrations/wagmi/config';

const shortenAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

const WalletConnectionCard = () => {
  const { address, chainId, connector, isConnected } = useAccount();
  const activeChain = config.chains.find((item) => item.id === chainId);
  const { data: balance, isLoading: isBalanceLoading, isError: balanceError } = useBalance({
    address,
    chainId,
    query: { enabled: Boolean(address && activeChain) },
  });
  const { connectors, connect, isPending, error, reset } = useConnect();
  const { disconnect } = useDisconnect();
  const [copied, setCopied] = useState(false);

  const copyAddress = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const connectWallet = (name: string) => {
    const match = connectors.find((item) => item.name === name);
    if (match) connect({ connector: match });
  };

  return (
    <Card className="border-gray-800 bg-gradient-to-br from-gray-900/80 to-black/80">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <CardTitle className="flex items-center gap-2 text-lg text-white">
          <Wallet className="h-5 w-5 text-red-400" /> On-chain wallet
        </CardTitle>
        {isConnected && (
          <Button onClick={() => disconnect()} variant="outline" size="sm" className="border-gray-700 text-gray-300">
            <Unplug className="mr-2 h-4 w-4" /> Disconnect
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isConnected && address ? (
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-white">{connector?.name ?? 'Connected wallet'}</p>
                <span className="rounded-full bg-green-950 px-2 py-0.5 text-xs text-green-400">Connected</span>
              </div>
              <p className="mt-1 font-mono text-sm text-gray-400">{shortenAddress(address)}</p>
              <button onClick={copyAddress} className="mt-2 inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300">
                <Copy className="h-3 w-3" /> {copied ? 'Copied' : 'Copy address'}
              </button>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-gray-500">Native balance on {activeChain?.name ?? 'current network'}</p>
              <p className="mt-1 text-xl font-semibold text-white">
                {isBalanceLoading ? 'Loading…' : balanceError ? 'Unavailable' : balance ? `${Number(balance.formatted).toFixed(6)} ${balance.symbol}` : '—'}
              </p>
              {!activeChain && <p className="mt-1 text-xs text-amber-400">Switch to Ethereum, Base, or Polygon to read the native balance.</p>}
            </div>
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm text-gray-400">Connect a wallet to view its public address and native coin balance. This does not request a signature or transaction.</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {['MetaMask', 'Coinbase Wallet', 'WalletConnect'].map((name) => {
                const unavailable = name === 'WalletConnect' && !walletConnectProjectId;
                return (
                  <Button
                    key={name}
                    onClick={() => { reset(); connectWallet(name); }}
                    disabled={isPending || unavailable}
                    variant="outline"
                    className="justify-start border-gray-700 bg-gray-900 text-gray-100 hover:bg-gray-800"
                    title={unavailable ? 'Set VITE_WALLETCONNECT_PROJECT_ID to enable WalletConnect' : undefined}
                  >
                    {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wallet className="mr-2 h-4 w-4" />}
                    {name}
                  </Button>
                );
              })}
            </div>
            {!walletConnectProjectId && <p className="mt-3 text-xs text-amber-400">WalletConnect requires a project ID. Add VITE_WALLETCONNECT_PROJECT_ID to your .env to enable it.</p>}
            {error && <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-red-400"><AlertCircle className="h-4 w-4 shrink-0" />{error.message}</p>}
            <a href="https://ethereum.org/wallets/" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-300">
              Wallet help <ExternalLink className="h-3 w-3" />
            </a>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default WalletConnectionCard;
