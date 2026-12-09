// Freely licensed Wikimedia Commons photos for the sample stops (Goa, Jaipur), shipped with the app.
// Files: public/photos/sample/<id>.jpg (made smaller). Credits: public/photos/sample/credits.json.
import type { PlacePhotoRef } from "../lib/types";

// Each path is written out in full so the one-file build can find and embed it.
const ref = (path: string, credit: string, license: string, creditUri: string): PlacePhotoRef =>
  ({ name: `local:${path}`, source: "commons", credit, license, creditUri });

export const SAMPLE_PHOTOS: Record<string, PlacePhotoRef> = {
  "jp-amber": ref("photos/sample/jp-amber.jpg", "Jakub Hałun", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg"),
  "jp-panna": ref("photos/sample/jp-panna.jpg", "Chainwit.", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Amer_Jaipur_-_Panna_Meena_ka_Kund_(2022)_-_img_02.jpg"),
  "jp-anokhi": ref("photos/sample/jp-anokhi.jpg", "Ketayun, Katz", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Anokhi_Museum.jpg"),
  "jp-jalmahal": ref("photos/sample/jp-jalmahal.jpg", "A.Savin", "FAL", "https://commons.wikimedia.org/wiki/File:Jaipur_03-2016_39_Jal_Mahal_-_Water_Palace.jpg"),
  "jp-hawa": ref("photos/sample/jp-hawa.jpg", "Chainwit.", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:East_facade_Hawa_Mahal_Jaipur_from_ground_level_(July_2022)_-_img_01.jpg"),
  "jp-citypalace": ref("photos/sample/jp-citypalace.jpg", "Jakub Hałun", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Chandra_Mahal%2C_City_Palace%2C_Jaipur%2C_20191218_0951_9043.jpg"),
  "jp-jantar": ref("photos/sample/jp-jantar.jpg", "Knowledge Seeker", "Public domain", "https://commons.wikimedia.org/wiki/File:Jantar_Mantar_at_Jaipur.jpg"),
  "jp-oldtown": ref("photos/sample/jp-oldtown.jpg", "Michael Day", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Palace_Guard_(6652758339).jpg"),
  "jp-patrika": ref("photos/sample/jp-patrika.jpg", "RAHUL451187", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Patrika_Gate.jpg"),
  "jp-galta": ref("photos/sample/jp-galta.jpg", "Sharvarism", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Zanana_Kund_Aur_Galta_Ji_Ka_Mandir_-_edited.jpg"),
  "ga-panjimchurch": ref("photos/sample/ga-panjimchurch.jpg", "User:Vegpuff", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Our_Lady_of_the_Immaculate_Conception_Church%2C_Goa.jpg"),
  "ga-miramar": ref("photos/sample/ga-miramar.jpg", "Nikhilb239", "CC BY 3.0", "https://commons.wikimedia.org/wiki/File:Miramar_24022016.jpg"),
  "ga-bomjesus": ref("photos/sample/ga-bomjesus.jpg", "iMahesh", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Front_Elevation_of_Basilica_of_Bom_Jesus.jpg"),
  "ga-se": ref("photos/sample/ga-se.jpg", "Nanditasr", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:S%C3%A9_Cathedral%2C_Old_Goa.JPG"),
  "ga-reismagos": ref("photos/sample/ga-reismagos.jpg", "Rajib Ghosh", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Reis_Magos_Fort_-_View_from_Mandovi_River.JPG"),
  "ga-aguada": ref("photos/sample/ga-aguada.jpg", "Nanasur at English Wikipedia", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Fort_aguada.jpg"),
  "ga-sinquerim": ref("photos/sample/ga-sinquerim.jpg", "The uploader on Wikimedia Commons received this from the author/copyright holder", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:A_view_of_Sinquerim_Beach_near_Panaji%2C_Goa_(December_2018).jpg"),
  "ga-calangute": ref("photos/sample/ga-calangute.jpg", "Aditya Mandke", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Sunset_at_Calangute.jpg"),
  "ga-anjuna": ref("photos/sample/ga-anjuna.jpg", "Vyacheslav Argenberg", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Anjuna_Beach%2C_Goa%2C_India%2C_Legendary_Curlies_beach_shack.jpg"),
  "ga-chapora": ref("photos/sample/ga-chapora.jpg", "Nikhilb239", "CC BY 3.0", "https://commons.wikimedia.org/wiki/File:Fort_Chapora_26012016.jpg"),
  "ga-shack": ref("photos/sample/ga-shack.jpg", "Aditya Mandke", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Sunset_at_Calangute.jpg"),
  "ga-palolem": ref("photos/sample/ga-palolem.jpg", "iMahesh", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Palolem_Beach%2C_South_Goa.jpg"),
  "ga-cabo": ref("photos/sample/ga-cabo.jpg", "Trinidade", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Cabo_de_Rama_Entrance.jpg"),
  "ga-dona": ref("photos/sample/ga-dona.jpg", "SahilSahadevan", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Fishing_Boats_anchored_at_Dona_Paula_%2C_Goa.jpg"),
  "ga-vagator": ref("photos/sample/ga-vagator.jpg", "Ashi ashlesh", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Beachviewvegator.jpg"),
  "jp-albert": ref("photos/sample/jp-albert.jpg", "Ajit Kumar Majhi", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Albert_Hall_(_Jaipur_).jpg"),
  "jp-nahargarh": ref("photos/sample/jp-nahargarh.jpg", "Sanyam Bahga", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Nahargarh_13.jpg"),
  "ga-baga": ref("photos/sample/ga-baga.jpg", "Gayatri Priyadarshini", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Foams_on_the_beach.jpg"),
  "ga-titos": ref("photos/sample/ga-titos.jpg", "Slyronit", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Glow_sticks_on_Baga_beach_at_night.jpg"),
  "ga-mapusa": ref("photos/sample/ga-mapusa.jpg", "Fredericknoronha", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Entrance_to_the_Mapusa_Market,_Goa,_India.JPG"),
  "ga-fontainhas": ref("photos/sample/ga-fontainhas.jpg", "iMahesh", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Road_along_Vasco-da-gama_residence_in_Fontainhas,_Panaji.jpg"),
  "ga-panjimmarket": ref("photos/sample/ga-panjimmarket.jpg", "Hardik Nag", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Panjim_Municipal_Market.jpg"),
  "ga-viva": ref("photos/sample/ga-viva.jpg", "urbzoo", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Hotel_Viva_Panjim,_178,_31st_January_Road_-_19th-20th_century_(4275518367).jpg"),
};

export const CITY_PHOTOS: Record<string, { file: string; credit: string; license: string; creditUri: string }> = {
  "jaipur": { file: "photos/sample/city-jaipur.jpg", credit: "Chainwit.", license: "CC BY-SA 4.0", creditUri: "https://commons.wikimedia.org/wiki/File:East_facade_Hawa_Mahal_Jaipur_from_ground_level_(July_2022)_-_img_01.jpg" },
  "goa": { file: "photos/sample/city-goa.jpg", credit: "Sam 8393", license: "CC BY-SA 4.0", creditUri: "https://commons.wikimedia.org/wiki/File:BeachFun.jpg" },
};
