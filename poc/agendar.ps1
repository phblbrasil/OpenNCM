# O modo padrão executa uma vez e remove a tarefa temporária.
param([switch]$Diario)
$ErrorActionPreference = 'Stop'
$nome = if ($Diario) { 'OpenNCM-Diario' } else { "OpenNCM-Teste-$PID" }
$python = (Get-Command python -CommandType Application | Select-Object -First 1).Source
$script = Join-Path $PSScriptRoot 'atualizar.py'
$acao = New-ScheduledTaskAction -Execute $python -Argument ('"{0}"' -f $script)
$opcoes = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
if ($Diario) {
    $gatilho = New-ScheduledTaskTrigger -Daily -At '03:00'
    Register-ScheduledTask -TaskName $nome -Action $acao -Settings $opcoes -Trigger $gatilho
    return
}
Register-ScheduledTask -TaskName $nome -Action $acao -Settings $opcoes | Out-Null
try {
    Start-ScheduledTask -TaskName $nome
    $limite = (Get-Date).AddMinutes(4)
    do {
        Start-Sleep -Seconds 2
        $info = Get-ScheduledTaskInfo -TaskName $nome
        $estado = (Get-ScheduledTask -TaskName $nome).State
        if ((Get-Date) -gt $limite) { throw 'Tempo de execução excedido' }
    } while ($estado -in 'Running','Queued' -or $info.LastTaskResult -eq 267011)
    if ($info.LastTaskResult -ne 0) { throw "Falha na coleta: $($info.LastTaskResult)" }
    $info | Select-Object TaskName, LastRunTime, LastTaskResult
} finally {
    Unregister-ScheduledTask -TaskName $nome -Confirm:$false
}
