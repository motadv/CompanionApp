document.addEventListener("DOMContentLoaded", () => {
  const CCWS_REGISTER_URL = APP_CONFIG.CCWS_URL + "/tv3/remote-device";

  const wrapper = document.getElementById("app-wrapper");
  const connectCompanionAppButton = document.getElementById(
    "connect-remote-device-button"
  );
  const exitButton = document.getElementById("exit-button");
  const pageFrame = document.getElementById("page-frame");

  let websocket = null;
  let handle = null;

  let target_origin = "*";

  // ---- Remote Device Logic ----

  async function registerAsRemoteDevice() {
    connectCompanionAppButton.disabled = true;
    connectCompanionAppButton.textContent = "Registrando Dispositivo...";

    const registrationBody = {
      deviceClass: "companion",
      supportedTypes: ["text/html"],
    };

    try {
      console.log("Companion: Registrando no CCWS");
      const response = await fetch(CCWS_REGISTER_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(registrationBody),
      });

      if (!response.ok) {
        throw new Error(
          `Falha no registro: ${response.status} ${response.statusText}`
        );
      }

      const data = await response.json();

      const websocketUrl = data.url;
      handle = data.handle;

      if (!websocketUrl || !handle) {
        throw new Error(
          "Reposta do servidor incompleta (Faltando websocket ou handle)."
        );
      }

      console.log(`Companion: Registro OK. Handle: ${handle}`);
      console.log(`Companion: Conectado ao WebSocket em ${websocketUrl}`);

      initWebSocket(websocketUrl);
    } catch (error) {
      console.error("Companion: Erro crítico durante o registro!", error);
      connectCompanionAppButton.disabled = false;
      connectCompanionAppButton.textContent =
        "Falha no registro. Tentar novamente?";
    }
  }

  function initWebSocket(websocketUrl) {
    connectCompanionAppButton.textContent = "Conectando...";
    websocket = new WebSocket(websocketUrl);

    websocket.onopen = () => {
      console.log(`Companion: Conexão WS com CCWS estabelecida em ${websocket.url}.`);

      connectCompanionAppButton.textContent =
        "Aguardando programação da TV 3.0";
    };

    websocket.onmessage = (event) => {
      console.log("Companion: Mensagem recebida do CCWS", event.data);
      try {
        const message = JSON.parse(event.data);
        //Repassando mensagem para o iframe

        console.log("Message received: ", message)

        if (message.type == "open-app") {
          loadPage(message.payload);
        } else {
          sendToFrame(message);
        }
      } catch (e) {
        console.error("Companion: Erro ao parsear a mensagem do CCWS", e);
      }
    };

    websocket.onclose = () => {
      console.log("Companion: Conexão WS com CCWS fechada.");
      websocket = null;
      handle = null;
      connectCompanionAppButton.disabled = false;
      connectCompanionAppButton.textContent = "Conectar à TV 3.0";
    };

    websocket.onerror = (error) => {
      console.error("Companion: Erro no WebSocket", error);
    };
  }

  function sendToCCWS(payload) {
    if (!websocket || websocket.readyState !== WebSocket.OPEN) {
      console.warn(
        "Companion: WebSocket não está aberto. Mensagem não foi enviada",
        payload
      );
      return;
    }

    if (!handle) {
      console.warn(
        "Companion: Handle do dispositivo não foi definido. Mensagem não enviada",
        payload
      );
    }

    const messageToSend = {
      handle: handle,
      payload: payload, //Payload vindo do IFrame carregado
    };

    console.log("Companion: Enviando mensagem para o CCWS", messageToSend);
    websocket.send(JSON.stringify(messageToSend));
  }

  // ---- IFrame Logic ----

  // Mensagem recebida DO IFRAME -> Repassada para o CCWS
  window.addEventListener("message", (event) => {

    // if (target_origin && event.origin !== target_origin) {
    //   return;
    // }

    const message = event.data;
    if (message && message.type === "iframe-message") {
      console.log("Companion: Mensagem recebida do Iframe", message.payload);
      // Repassa o payload da mensagem para o CCWS
      sendToCCWS(message.payload);
    } else {
      console.log("Companion: Not equal message type and iframe-message");
    }
  });

  function sendToFrame(payload) {
    if (pageFrame.contentWindow) {
      const message = {
        type: "ccws-message",
        payload: payload,
      };

      pageFrame.contentWindow.postMessage(message, target_origin);
    }
  }
  function showInitialState() {
    wrapper.classList.remove("state-loaded");
    wrapper.classList.add("state-initial");
  }

  function showLoadedState() {
    wrapper.classList.add("state-loaded");
    wrapper.classList.remove("state-initial");
  }

  function loadPage(url) {
    console.log("Companion: Carregando página de interatividade da TV3.0...");
    pageFrame.src = url;
    pageFrame.onload = () => {
      console.log("Companion: Página de interatividade carregada.");
      showLoadedState();
      sendToCCWS({ event: "page_loaded", page: url });
    };
  }

  function exitPage() {
    console.log("Companion: Saindo da página de interatividade...");
    pageFrame.src = "about:blank";

    showInitialState();
    sendToCCWS({ event: "page_exited" });
  }

  // -- Inicialização do Companion App --

  showInitialState();
  connectCompanionAppButton.addEventListener("click", registerAsRemoteDevice);
  // exitButton.addEventListener("click", exitPage);

  registerAsRemoteDevice();
});
