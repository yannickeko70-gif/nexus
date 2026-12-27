<!doctype html>
<html lang="{{ app()->getLocale() }}">
<body style="margin:0;padding:32px 16px;background:#f3f4fb;font-family:Arial,Helvetica,sans-serif;color:#12142b">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;overflow:hidden">
          <tr><td style="background:#2b3bff;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">Nexus</td></tr>
          <tr>
            <td style="padding:28px;font-size:16px;line-height:1.5">
              <p style="margin:0 0 16px">{{ __('Bonjour :name,', ['name' => $name]) }}</p>
              <p style="margin:0 0 20px">{{ __('Voici ton code pour choisir un nouveau mot de passe :') }}</p>
              <p style="margin:0 0 20px;padding:18px;background:#e6e9ff;border-radius:12px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px">{{ $code }}</p>
              <p style="margin:0 0 16px">{{ __("Il est valable :minutes minutes et ne sert qu'une fois.", ['minutes' => $minutes]) }}</p>
              <p style="margin:0;color:#5d6180;font-size:14px">{{ __("Tu n'as rien demandé ? Ignore cet e-mail, ton mot de passe ne change pas. Ne donne ce code à personne.") }}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
