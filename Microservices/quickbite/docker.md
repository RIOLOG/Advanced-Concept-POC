Docker alone:
docker run rabbitmq         ← one command, one container
docker run mongodb          ← one command, one container
docker run elasticsearch    ← one command, one container
docker run logstash         ← one command, one container
docker run kibana           ← one command, one container



Docker Compose:
One YAML file describes ALL containers
One command starts ALL of them together:

docker-compose up -d  ← starts everything ✅
docker-compose down   ← stops everything ✅


Docker         = running ONE app in a box
Docker Compose = running MULTIPLE apps in multiple boxes
                 that are all connected to each other


                 
