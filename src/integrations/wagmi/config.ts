import { coinbaseWallet, metaMask, walletConnect } from 'wagmi/connectors';
import { createConfig, http } from 'wagmi';
import { base, mainnet, polygon } from 'wagmi/chains';

const walletConnectProjectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID?.trim();

export const config = createConfig({
  chains: [mainnet, base, polygon],
  connectors: [
    metaMask(),
    coinbaseWallet({ appName: 'Coin Rich' }),
    ...(walletConnectProjectId
      ? [walletConnect({ projectId: walletConnectProjectId, showQrModal: true })]
      : []),
  ],
  transports: {
    [mainnet.id]: http(),
    [base.id]: http(),
    [polygon.id]: http(),
  },
});

export { walletConnectProjectId };
