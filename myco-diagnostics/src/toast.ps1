$ErrorActionPreference = 'Stop'
$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.UI.Notifications.ToastNotification, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$xml = [Windows.Data.Xml.Dom.XmlDocument]::new()
$xml.LoadXml('<toast duration="short"><visual><binding template="ToastGeneric"><text>Myco Diagnostics</text><text>Compute needs review</text></binding></visual><audio silent="true"/></toast>')
$xml.GetElementsByTagName('text').Item(1).InnerText = $env:MYCO_NOTICE
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
$notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Microsoft.Windows.PowerShell')
if ($notifier.Setting -ne [Windows.UI.Notifications.NotificationSetting]::Enabled) { exit 3 }
$notifier.Show($toast)
