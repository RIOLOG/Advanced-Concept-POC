# What logstash.conf does:
# input section:
# → Listens on TCP port 5000
# → Expects JSON format logs
# → Our Winston logger will send here

# filter section:
# → Processes each log
# → Adds timestamp if missing
# → Normalizes log level to lowercase

# output section:
# → Sends to Elasticsearch
# → Creates daily index: quickbite-logs-2026.05.19
# → Also prints to console for debugging