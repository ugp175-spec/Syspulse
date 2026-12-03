import psutil
import platform
import socket
from datetime import datetime

def collect_system_metrics():

    cpu_usage = psutil.cpu_percent(interval=1)

    memory = psutil.virtual_memory();

    disk = psutil.disk_usage("C:\\");

    hostname = socket.gethostname();

    operating_system =  platform.system();

    metrics = {
         "timestamp" : datetime.now().isoformat(),
         "hostname" : hostname,
         "operating_system" : operating_system,
         "cpu_usage" : cpu_usage,
         "ram_usage" : memory.percent,
         "ram_total_gb" : round(memory.total/ (1024 ** 3),2),
         "ram_available_gb" : round(memory.available / (1024 ** 3),2),
         "disk_usage" : disk.percent,
         "disk_free_gb" : round(disk.free / (1024 ** 3),2)
    }

    return metrics

if __name__ == "__main__" : 
    system_data = collect_system_metrics();
    print("\n=======THE==DATA=======\n");
    for key,value in system_data.items():
        print(f"{key} : {value}")
