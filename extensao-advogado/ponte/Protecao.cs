using System;
using System.Security.Cryptography;
using System.Text;

// Somente pipes anônimos. Nunca grave a chave nem a receba pela linha de comando.
class Protecao {
    static int Main(string[] args) {
        try {
            var scope = DataProtectionScope.CurrentUser;
            var input = Console.In.ReadToEnd();
            if (args.Length != 1) return 1;
            if (args[0] == "protect") {
                Console.Write(Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(input), null, scope)));
            } else if (args[0] == "unprotect") {
                Console.Write(Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(input), null, scope)));
            } else return 1;
            return 0;
        } catch { return 1; }
    }
}
