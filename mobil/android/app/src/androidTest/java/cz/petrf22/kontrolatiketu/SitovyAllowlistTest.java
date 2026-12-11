package cz.petrf22.kontrolatiketu;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.cert.CertPathValidatorException;
import javax.net.ssl.SSLHandshakeException;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Síťový allowlist z {@code res/xml/network_security_config.xml} na skutečném Androidu.
 *
 * <p>Test běží v procesu aplikace, takže na něj systém uplatní její síťovou konfiguraci stejně
 * jako na stažení výsledků přes {@code CapacitorHttp} a na Googlí {@code datatransport} —
 * všechno to jde přes {@code HttpURLConnection}. Ověřuje, že TLS projde jedině na server
 * výsledků a že spojení jinam selže už při ověření certifikátu.
 *
 * <p>Potřebuje zařízení nebo emulátor s internetem:
 * {@code ./gradlew :app:connectedDebugAndroidTest} ({@code docs/vydani.md}). Bez sítě
 * spadne — chyba DNS nebo připojení není {@link SSLHandshakeException}, takže offline zařízení
 * neprojde jako úspěch.
 */
@RunWith(AndroidJUnit4.class)
public class SitovyAllowlistTest {

    /** Musí sedět s {@code src/app/data/adresa-backendu.ts} a s allowlistem. */
    private static final String SERVER = "kontrolatiketu.petrf22.cz";

    @Test
    public void beziVProcesuAplikace() {
        // Jinak by se konfigurace aplikace na test nevztahovala.
        assertEquals(
            "cz.petrf22.kontrolatiketu",
            InstrumentationRegistry.getInstrumentation().getTargetContext().getPackageName()
        );
    }

    @Test
    public void serverVysledkuProjde() throws IOException {
        HttpURLConnection spojeni = otevri("https://" + SERVER + "/v1/manifest.json");
        try {
            assertEquals(200, spojeni.getResponseCode());
        } finally {
            spojeni.disconnect();
        }
    }

    @Test
    public void odesilaniZaznamuOdGooglu() {
        // Kam by posílal datatransport z ML Kitu, kdyby ho manifest neodstraňoval.
        ocekavejNeduveryhodnyCertifikat("https://firebaselogging-pa.googleapis.com/");
    }

    @Test
    public void bezneStrankySPlatnymCertifikatem() {
        ocekavejNeduveryhodnyCertifikat("https://www.google.com/");
        ocekavejNeduveryhodnyCertifikat("https://www.allwyn.cz/");
    }

    @Test
    public void nadrazenaDomenaServeruNeprojde() {
        // Výjimka v allowlistu patří jen serveru výsledků, ne celé doméně petrf22.cz.
        ocekavejNeduveryhodnyCertifikat("https://petrf22.cz/");
    }

    @Test
    public void nesifrovanyProvozNeprojdeAniNaServer() throws IOException {
        HttpURLConnection spojeni = otevri("http://" + SERVER + "/v1/manifest.json");
        try {
            spojeni.getResponseCode();
            fail("nešifrované spojení prošlo");
        } catch (IOException ocekavana) {
            // Starší Android hází UnknownServiceException („CLEARTEXT communication … not
            // permitted“), Android 16 obecnou IOException („Cleartext HTTP traffic …“).
            // Chyba sítě se tu neplete s blokem politiky — žádné spojení se nezkouší.
            String zprava = String.valueOf(ocekavana.getMessage());
            assertTrue(zprava, zprava.toLowerCase(java.util.Locale.ROOT).contains("cleartext"));
        } finally {
            spojeni.disconnect();
        }
    }

    private static void ocekavejNeduveryhodnyCertifikat(String adresa) {
        HttpURLConnection spojeni = null;
        try {
            spojeni = otevri(adresa);
            spojeni.getResponseCode();
            fail("spojení na " + adresa + " prošlo");
        } catch (SSLHandshakeException ocekavana) {
            assertTrue(
                adresa + ": TLS selhalo z jiného důvodu než nedůvěryhodného certifikátu: " + ocekavana,
                maPricinu(ocekavana, CertPathValidatorException.class)
            );
        } catch (IOException jina) {
            throw new AssertionError(adresa + ": očekávané selhání ověření certifikátu, ne " + jina, jina);
        } finally {
            if (spojeni != null) {
                spojeni.disconnect();
            }
        }
    }

    private static HttpURLConnection otevri(String adresa) throws IOException {
        HttpURLConnection spojeni = (HttpURLConnection) new URL(adresa).openConnection();
        spojeni.setConnectTimeout(15_000);
        spojeni.setReadTimeout(15_000);
        spojeni.setInstanceFollowRedirects(false);
        // Stejný jako aplikace (`stahovani.ts`).
        spojeni.setRequestProperty("User-Agent", "kontrola-tiketu");
        return spojeni;
    }

    private static boolean maPricinu(Throwable chyba, Class<? extends Throwable> typ) {
        for (Throwable t = chyba; t != null; t = t.getCause()) {
            if (typ.isInstance(t)) {
                return true;
            }
        }
        return false;
    }
}
