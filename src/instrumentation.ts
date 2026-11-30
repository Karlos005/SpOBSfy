export async function register(): Promise<void> {
  // O bot da Twitch precisa de uma ligação persistente, por isso só corre no
  // servidor Node.js. Não se espera pela ligação para não atrasar o arranque.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startTwitchBot } = await import("./lib/twitch-bot");
    startTwitchBot();
  }
}
